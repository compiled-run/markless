package dev.markless.mobile.view

import android.os.Handler
import android.os.Looper
import android.util.Log
import dev.markless.mobile.core.FetchBody
import dev.markless.mobile.core.FetchRequest
import dev.markless.mobile.core.FormPart
import dev.markless.mobile.core.JsValue
import dev.markless.mobile.core.Runtime
import dev.markless.mobile.core.ScriptEngine
import dev.markless.mobile.core.ScriptHost
import dev.markless.mobile.core.SocketEvent
import java.lang.reflect.InvocationTargetException
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.util.Locale
import java.util.UUID

/**
 * The app process's one JavaScript engine, shared by every screen and started the first time one needs it. The engine
 * class ships only in an APK whose payloads have a script; the host finds it by name and builds and runs without it.
 * Main thread only.
 */
object AppScriptEngine : ScriptHost {
	const val ENGINE_CLASS = "dev.markless.mobile.engine.HermesEngine"
	const val TAG = "MarklessScript"

	private var engine: ScriptEngine? = null
	private val random = SecureRandom()
	private val listeners = LinkedHashSet<(Int) -> Unit>()
	/** Whether the engine started inside the entry now running, rather than ahead of it. */
	private var startedInEntry = false
	private var firstEntryLogged = false

	/** How many times this process started the engine: 0 or 1. */
	var starts = 0
		private set

	/** Whether this app was built with the engine. */
	val available: Boolean by lazy {
		try {
			Class.forName(ENGINE_CLASS, false, AppScriptEngine::class.java.classLoader)
			true
		} catch (_: ClassNotFoundException) {
			false
		}
	}

	fun onStart(listener: (Int) -> Unit) { listeners.add(listener) }

	fun removeOnStart(listener: (Int) -> Unit) { listeners.remove(listener) }

	override fun start(): ScriptEngine = engine ?: create()

	private fun create(): ScriptEngine {
		val type = try {
			Class.forName(ENGINE_CLASS)
		} catch (_: ClassNotFoundException) {
			throw MarklessHostError("this payload runs JavaScript and the app was built without the engine ($ENGINE_CLASS)")
		}
		val started = System.nanoTime()
		val instance = type.getConstructor().newInstance()
		val evaluate = type.getMethod("evaluate", String::class.java)
		Log.i(TAG, "engine start ${millis(System.nanoTime() - started)} ms")
		val created = object : ScriptEngine {
			override fun evaluate(source: String): String = try {
				evaluate.invoke(instance, source) as String
			} catch (e: InvocationTargetException) {
				throw e.targetException
			}
		}
		engine = created
		starts++
		startedInEntry = true
		for (listener in listeners.toList()) listener(starts)
		return created
	}

	override fun seed(): String = ByteArray(32).also(random::nextBytes).joinToString("") { "%02x".format(it) }

	/** Starts the engine and loads [runtime]'s script before any entry needs it. */
	fun warm(runtime: Runtime) {
		val started = System.nanoTime()
		if (!runtime.warm()) return
		startedInEntry = false
		Log.i(TAG, "engine warm ${millis(System.nanoTime() - started)} ms")
	}

	fun entryRan(nanos: Long) {
		if (firstEntryLogged) return
		firstEntryLogged = true
		Log.i(TAG, "first script entry ${millis(nanos)} ms (engine ${if (startedInEntry) "cold" else "warm"})")
	}

	private fun millis(nanos: Long) = String.format(Locale.ROOT, "%.1f", nanos / 1e6)
}

/** The requests and sockets one screen's script made: each request is sent on its own thread and answered on the main thread, unless aborted first. */
internal class ScriptServices(private val context: android.content.Context) {
	private val main = Handler(Looper.getMainLooper())
	private var stopped = false
	private val inFlight = HashMap<Int, Request>()

	private class Request {
		@Volatile var connection: HttpURLConnection? = null
		@Volatile var cancelled = false

		fun cancel() {
			cancelled = true
			connection?.let { runCatching { it.disconnect() } }
		}
	}

	fun fetch(id: Int, request: FetchRequest, answered: (JsValue) -> Unit) {
		val call = Request()
		inFlight[id] = call
		Thread {
			val response = send(request, call)
			main.post { if (inFlight[id] === call) inFlight.remove(id); if (!stopped && !call.cancelled) answered(response) }
		}.start()
	}

	/** The script aborted request [id]: it is cancelled and its answer, if one still arrives, is dropped. */
	fun abort(id: Int) {
		inFlight.remove(id)?.cancel()
	}

	private val sockets = HashMap<Int, ScriptSocket>()

	/** Opens the script's socket [id]; [reported] gets what it reports, in order, until it closes or the screen goes. */
	fun openSocket(id: Int, url: String, protocols: List<String>, reported: (List<SocketEvent>) -> Unit) {
		sockets[id] = ScriptSocket(id, url, protocols, ScriptCookies.jar(context)) { events ->
			if (events.any { it is SocketEvent.Close }) sockets.remove(id)
			if (!stopped) reported(events)
		}
	}

	fun sendSocket(id: Int, data: String) {
		sockets[id]?.send(data)
	}

	/** The script closed socket [id], or its page went away for good (1001), when it reports nothing more. */
	fun closeSocket(id: Int, code: Int?, reason: String?) {
		if (code == 1001) sockets.remove(id)?.drop() else sockets[id]?.close(code, reason)
	}

	/** The screen is gone: every request is cancelled, every socket closes, and no answer lands after this. */
	fun stop() {
		stopped = true
		for (call in inFlight.values) call.cancel()
		inFlight.clear()
		for (socket in sockets.values) socket.drop()
		sockets.clear()
	}

	/**
	 * A FormData as a browser sends it: each entry a part, a file's with its filename, its type and its bytes, read from the
	 * file the picker chose (by its URI, the reference the host gave it) or from the text it was made of.
	 */
	private fun multipart(parts: List<FormPart>, boundary: String): ByteArray {
		val out = java.io.ByteArrayOutputStream()
		val quoted = { text: String -> text.replace("\"", "%22").replace("\r", "%0D").replace("\n", "%0A") }
		val write = { text: String -> out.write(text.toByteArray(Charsets.UTF_8)) }
		for (part in parts) {
			write("--$boundary\r\nContent-Disposition: form-data; name=\"${quoted(part.name)}\"")
			val file = part.file
			if (file == null) write("\r\n\r\n${part.text}\r\n")
			else {
				write("; filename=\"${quoted(file.name)}\"\r\nContent-Type: ${file.type.ifEmpty { "application/octet-stream" }}\r\n\r\n")
				if (file.ref != null) context.contentResolver.openInputStream(android.net.Uri.parse(file.ref))!!.use { it.copyTo(out) }
				else write(file.text.orEmpty())
				write("\r\n")
			}
		}
		write("--$boundary--\r\n")
		return out.toByteArray()
	}

	private fun send(request: FetchRequest, call: Request): JsValue {
		try {
			val jar = ScriptCookies.jar(context)
			var address = URL(request.url)
			var method = request.method
			var body = request.body
			var hops = 0
			// Each hop of a redirect sends and keeps cookies as the first does, as a browser follows one.
			while (true) {
				val connection = address.openConnection() as HttpURLConnection
				call.connection = connection
				if (call.cancelled) connection.disconnect()
				try {
					connection.instanceFollowRedirects = false
					connection.requestMethod = method
					for ((name, value) in request.headers) {
						if (body == null && request.body != null && name.equals("content-type", ignoreCase = true)) continue
						connection.addRequestProperty(name, value)
					}
					if (request.cookies) jar.header(address.toURI())?.let { connection.setRequestProperty("Cookie", it) }
					when (val sent = body) {
						is FetchBody.Text -> {
							connection.doOutput = true
							connection.outputStream.use { it.write(sent.text.toByteArray(Charsets.UTF_8)) }
						}
						is FetchBody.Form -> {
							val boundary = "MarklessBoundary" + UUID.randomUUID().toString().replace("-", "")
							if (request.headers.none { it.first.equals("content-type", ignoreCase = true) })
								connection.setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
							val bytes = multipart(sent.parts, boundary)
							connection.doOutput = true
							connection.outputStream.use { it.write(bytes) }
						}
						null -> {}
					}
					val status = connection.responseCode
					if (request.cookies) jar.keep(address.toURI(), connection.headerFields)
					val location = connection.getHeaderField("Location")
					if (status in REDIRECTS && location != null) {
						if (hops == MAX_REDIRECTS) return JsValue.Obj(linkedMapOf("error" to JsValue.Str("too many redirects from ${request.url}")))
						hops++
						address = URL(address, location)
						// A 303, or a 301 or 302 after a POST, follows with a GET and no body, as fetch does.
						if (status == 303 || ((status == 301 || status == 302) && method == "POST")) {
							method = "GET"
							body = null
						}
						continue
					}
					val text = (if (status >= 400) connection.errorStream else connection.inputStream)?.use { String(it.readBytes(), Charsets.UTF_8) } ?: ""
					val headers = connection.headerFields.entries.filter { it.key != null }.flatMap { (name, values) -> values.map { JsValue.Arr(mutableListOf(JsValue.Str(name.lowercase(Locale.ROOT)), JsValue.Str(it))) } }
					return JsValue.Obj(linkedMapOf(
						"status" to JsValue.Num(status.toDouble()),
						"statusText" to JsValue.Str(connection.responseMessage ?: ""),
						"headers" to JsValue.Arr(headers.toMutableList()),
						"body" to JsValue.Str(text),
					))
				} finally {
					connection.disconnect()
				}
			}
		} catch (e: Exception) {
			return JsValue.Obj(linkedMapOf("error" to JsValue.Str(e.message ?: e.toString())))
		}
	}

	private companion object {
		/** The statuses fetch follows a Location of, and how many hops it follows before it fails, as a browser's does. */
		val REDIRECTS = setOf(301, 302, 303, 307, 308)
		const val MAX_REDIRECTS = 20
	}
}
