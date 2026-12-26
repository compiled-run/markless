package dev.markless.mobile.view

import android.os.Handler
import android.os.Looper
import android.util.Base64
import dev.markless.mobile.core.CookieJar
import dev.markless.mobile.core.SocketEvent
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.EOFException
import java.io.InputStream
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URI
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import javax.net.ssl.SSLSocketFactory

/**
 * One script WebSocket (RFC 6455), text frames only: it connects and writes on its own thread and reads on another. What
 * the connection reports is handed to [report] on the main thread in order; everything that arrived while the main thread
 * was busy goes in one call, so a burst of messages costs one script entry and one layout, not one each.
 */
internal class ScriptSocket(
	private val id: Int,
	private val url: String,
	private val protocols: List<String>,
	private val cookies: CookieJar,
	private val report: (List<SocketEvent>) -> Unit,
) {
	private val main = Handler(Looper.getMainLooper())
	private val writer = Executors.newSingleThreadExecutor()
	private val random = SecureRandom()
	private val lock = Any()
	private var pending = ArrayList<SocketEvent>()
	private var flushing = false
	private var finished = false
	@Volatile private var dropped = false
	@Volatile private var socket: Socket? = null
	@Volatile private var closeSent = false

	init {
		later { connect() }
	}

	/** Runs [task] on the writer thread, unless the socket is finished and the thread stopped. */
	private fun later(task: () -> Unit) {
		try {
			writer.execute(task)
		} catch (_: RejectedExecutionException) {}
	}

	fun send(text: String) {
		later { runCatching { frame(0x1, text.toByteArray(Charsets.UTF_8)) } }
	}

	/** The script's `close()`: the closing handshake (no status code when [code] is null), whose end reports the close. */
	fun close(code: Int?, reason: String?) {
		later { sendClose(code, reason) }
	}

	/** The page went away for good: the socket closes going away (1001) and reports nothing more. */
	fun drop() {
		dropped = true
		later {
			sendClose(1001, null)
			runCatching { socket?.close() }
		}
		writer.shutdown()
	}

	private fun sendClose(code: Int?, reason: String?) {
		if (closeSent) return
		val open = socket ?: run { fail(); runCatching { socket?.close() }; return }
		closeSent = true
		val payload = if (code == null) ByteArray(0) else byteArrayOf((code shr 8).toByte(), code.toByte()) + (reason ?: "").toByteArray(Charsets.UTF_8)
		runCatching {
			frame(0x8, payload)
			open.soTimeout = CLOSE_WAIT_MS
		}.onFailure { fail() }
	}

	private fun connect() {
		val made = try {
			handshake()
		} catch (_: Exception) {
			fail()
			return
		}
		if (dropped) {
			runCatching { made.first.close() }
			return
		}
		push(listOf(SocketEvent.Open(id, made.second, "")))
		Thread({ read(made.first) }, "MarklessSocket-$id").start()
	}

	/** Opens the connection and runs the opening handshake: the socket, and the subprotocol the server chose. */
	private fun handshake(): Pair<Socket, String> {
		val uri = URI(url)
		val secure = uri.scheme == "wss"
		val port = if (uri.port >= 0) uri.port else if (secure) 443 else 80
		val opened = if (secure) SSLSocketFactory.getDefault().createSocket() else Socket()
		socket = opened
		opened.connect(InetSocketAddress(uri.host, port), CONNECT_MS)
		opened.tcpNoDelay = true
		val key = Base64.encodeToString(ByteArray(16).also(random::nextBytes), Base64.NO_WRAP)
		val target = (uri.rawPath?.ifEmpty { null } ?: "/") + (uri.rawQuery?.let { "?$it" } ?: "")
		val host = if (uri.port >= 0) "${uri.host}:${uri.port}" else uri.host
		val request = StringBuilder()
			.append("GET $target HTTP/1.1\r\nHost: $host\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n")
			.append("Sec-WebSocket-Key: $key\r\nSec-WebSocket-Version: 13\r\n")
		if (protocols.isNotEmpty()) request.append("Sec-WebSocket-Protocol: ${protocols.joinToString(", ")}\r\n")
		// The app's cookies go in the handshake, and the ones its answer sets are kept, as a browser's do.
		cookies.header(uri)?.let { request.append("Cookie: $it\r\n") }
		request.append("\r\n")
		opened.getOutputStream().apply { write(request.toString().toByteArray(Charsets.UTF_8)); flush() }
		val input = BufferedInputStream(opened.getInputStream())
		val status = line(input)
		if (status.split(' ').getOrNull(1) != "101") throw IllegalStateException("the server answered $status")
		val headers = HashMap<String, String>()
		val setCookies = ArrayList<String>()
		while (true) {
			val header = line(input)
			if (header.isEmpty()) break
			val colon = header.indexOf(':')
			if (colon <= 0) continue
			val name = header.substring(0, colon).trim().lowercase()
			val value = header.substring(colon + 1).trim()
			if (name == "set-cookie") setCookies.add(value) else headers[name] = value
		}
		cookies.keep(uri, mapOf("Set-Cookie" to setCookies))
		val expected = Base64.encodeToString(MessageDigest.getInstance("SHA-1").digest((key + GUID).toByteArray(Charsets.US_ASCII)), Base64.NO_WRAP)
		if (headers["sec-websocket-accept"] != expected) throw IllegalStateException("the server's Sec-WebSocket-Accept is wrong")
		if (headers["upgrade"]?.lowercase() != "websocket") throw IllegalStateException("the server did not upgrade to websocket")
		val chosen = headers["sec-websocket-protocol"] ?: ""
		if (chosen.isNotEmpty() && chosen !in protocols) throw IllegalStateException("the server chose a subprotocol not offered")
		if (!headers["sec-websocket-extensions"].isNullOrEmpty()) throw IllegalStateException("the server chose an extension not offered")
		reading = input
		return opened to chosen
	}

	private var reading: InputStream? = null

	private fun read(opened: Socket) {
		val input = reading ?: opened.getInputStream()
		val message = ByteArrayOutputStream()
		try {
			while (true) {
				val first = input.readByte()
				val second = input.readByte()
				val fin = first and 0x80 != 0
				val opcode = first and 0x0f
				var length = (second and 0x7f).toLong()
				if (length == 126L) length = ((input.readByte() shl 8) or input.readByte()).toLong()
				else if (length == 127L) length = (0 until 8).fold(0L) { at, _ -> (at shl 8) or input.readByte().toLong() }
				val mask = if (second and 0x80 != 0) ByteArray(4) { input.readByte().toByte() } else null
				if (length > MAX_MESSAGE) throw IllegalStateException("a frame of $length bytes")
				val payload = ByteArray(length.toInt())
				var at = 0
				while (at < payload.size) {
					val got = input.read(payload, at, payload.size - at)
					if (got < 0) throw EOFException()
					at += got
				}
				if (mask != null) for (index in payload.indices) payload[index] = (payload[index].toInt() xor mask[index % 4].toInt()).toByte()
				when (opcode) {
					0x0, 0x1 -> {
						message.write(payload)
						if (message.size() > MAX_MESSAGE) throw IllegalStateException("a message over $MAX_MESSAGE bytes")
						if (fin) {
							push(listOf(SocketEvent.Message(id, message.toString(Charsets.UTF_8.name()))))
							message.reset()
						}
					}
					0x2 -> {
						later { sendClose(1003, TEXT_ONLY) }
						push(listOf(SocketEvent.Error(id), SocketEvent.Close(id, 1003, TEXT_ONLY, false)), finishing = true)
						return
					}
					0x8 -> {
						val code = if (payload.size >= 2) ((payload[0].toInt() and 0xff) shl 8) or (payload[1].toInt() and 0xff) else 1005
						val reason = if (payload.size > 2) String(payload, 2, payload.size - 2, Charsets.UTF_8) else ""
						if (!closeSent) later { if (!closeSent) runCatching { closeSent = true; frame(0x8, payload.copyOf(minOf(payload.size, 2))) } }
						push(listOf(SocketEvent.Close(id, code, reason, true)), finishing = true)
						later { runCatching { opened.close() } }
						return
					}
					0x9 -> later { runCatching { frame(0xa, payload) } }
				}
			}
		} catch (_: Exception) {
			fail()
		} finally {
			if (!dropped) later { runCatching { opened.close() } }
		}
	}

	/** The connection failed or was lost before a close frame: an error, then a close with 1006. */
	private fun fail() {
		push(listOf(SocketEvent.Error(id), SocketEvent.Close(id, 1006, "", false)), finishing = true)
	}

	/** A client-to-server frame (RFC 6455 section 5.2): final and masked. Writer thread only. */
	private fun frame(opcode: Int, payload: ByteArray) {
		val out: OutputStream = (socket ?: return).getOutputStream()
		val head = ByteArrayOutputStream()
		head.write(0x80 or opcode)
		when {
			payload.size < 126 -> head.write(0x80 or payload.size)
			payload.size < 0x10000 -> { head.write(0x80 or 126); head.write(payload.size shr 8); head.write(payload.size and 0xff) }
			else -> { head.write(0x80 or 127); for (shift in 56 downTo 0 step 8) head.write(((payload.size.toLong() shr shift) and 0xff).toInt()) }
		}
		val mask = ByteArray(4).also(random::nextBytes)
		head.write(mask)
		val masked = ByteArray(payload.size) { (payload[it].toInt() xor mask[it % 4].toInt()).toByte() }
		head.write(masked)
		out.write(head.toByteArray())
		out.flush()
	}

	private fun push(events: List<SocketEvent>, finishing: Boolean = false) {
		synchronized(lock) {
			if (finished || dropped) return
			if (finishing) finished = true
			pending.addAll(events)
			if (flushing) return
			flushing = true
		}
		main.post {
			val batch = synchronized(lock) {
				flushing = false
				pending.also { pending = ArrayList() }
			}
			if (!dropped && batch.isNotEmpty()) report(batch)
			if (synchronized(lock) { finished }) writer.shutdown()
		}
	}

	private companion object {
		const val GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
		const val TEXT_ONLY = "a phone's WebSocket takes text only"
		const val CONNECT_MS = 30_000
		const val CLOSE_WAIT_MS = 30_000
		const val MAX_MESSAGE = 64L * 1024 * 1024

		fun InputStream.readByte(): Int {
			val value = read()
			if (value < 0) throw EOFException()
			return value
		}

		/** One header line of the opening handshake, without its CRLF. */
		fun line(input: InputStream): String {
			val out = ByteArrayOutputStream()
			while (true) {
				val value = input.readByte()
				if (value == '\n'.code) break
				if (value != '\r'.code) out.write(value)
			}
			return out.toString(Charsets.ISO_8859_1.name())
		}
	}
}
