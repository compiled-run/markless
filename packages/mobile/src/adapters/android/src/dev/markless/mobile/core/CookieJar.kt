package dev.markless.mobile.core

import java.io.File
import java.net.CookieManager
import java.net.CookiePolicy
import java.net.CookieStore
import java.net.HttpCookie
import java.net.URI

/**
 * A cookie jar as a browser keeps one: requests send its cookies and keep the ones a response sets, a WebSocket address by
 * its http or https twin. Cookies with an expiry are written to [file], when there is one, and read back by the next jar
 * on it, as they outlive a browser; session cookies end with the jar.
 */
class CookieJar(file: File?) {
	private val manager = CookieManager(SavedCookieStore(file), CookiePolicy.ACCEPT_ALL)

	private fun cookieUri(uri: URI): URI = when (uri.scheme) {
		"ws" -> URI("http", uri.rawAuthority, uri.rawPath, uri.rawQuery, null)
		"wss" -> URI("https", uri.rawAuthority, uri.rawPath, uri.rawQuery, null)
		else -> uri
	}

	/**
	 * The `Cookie` header the jar sends to [uri], as a browser writes it (RFC 6265: `name=value` pairs, longer paths first),
	 * null when it holds none for it: a cookie whose path covers the URI's, and a Secure one only over https or wss.
	 */
	@Synchronized
	fun header(uri: URI): String? {
		val address = cookieUri(uri)
		val path = address.rawPath?.ifEmpty { null } ?: "/"
		val secure = address.scheme == "https"
		val sent = manager.cookieStore.get(address).filter { cookie ->
			val scope = cookie.path ?: "/"
			!cookie.hasExpired() && (!cookie.secure || secure) &&
				(path == scope || (path.startsWith(scope) && (scope.endsWith("/") || path[scope.length] == '/')))
		}.sortedByDescending { (it.path ?: "/").length }
		return if (sent.isEmpty()) null else sent.joinToString("; ") { "${it.name}=${it.value}" }
	}

	/** Keeps the cookies a response to [uri] sets, given its header lines by name in any case. */
	@Synchronized
	fun keep(uri: URI, headers: Map<String?, List<String>>) {
		val lines = headers.entries.filter { it.key.equals("set-cookie", ignoreCase = true) }.flatMap { it.value }
		if (lines.isNotEmpty()) manager.put(cookieUri(uri), mapOf("Set-Cookie" to lines))
	}

	/** Every cookie in memory, and those with an expiry written to [file] on each change and read back when made. */
	private class SavedCookieStore(private val file: File?) : CookieStore {
		private val memory = CookieManager().cookieStore
		private val expiries = HashMap<HttpCookie, Long>()
		private val uris = HashMap<HttpCookie, String>()

		init {
			if (file != null && file.exists()) for (line in file.readLines()) {
				val parts = line.split('\t')
				if (parts.size != 3) continue
				val expiry = parts[1].toLongOrNull() ?: continue
				val left = (expiry - System.currentTimeMillis()) / 1000
				val cookie = runCatching { HttpCookie.parse(parts[2]).firstOrNull() }.getOrNull() ?: continue
				if (left <= 0) continue
				cookie.maxAge = left
				memory.add(URI(parts[0]), cookie)
				expiries[cookie] = expiry
				uris[cookie] = parts[0]
			}
		}

		override fun add(uri: URI?, cookie: HttpCookie) {
			memory.add(uri, cookie)
			if (cookie.maxAge > 0 && uri != null) {
				expiries[cookie] = System.currentTimeMillis() + cookie.maxAge * 1000
				uris[cookie] = uri.toString()
			} else {
				expiries.remove(cookie)
				uris.remove(cookie)
			}
			save()
		}

		override fun get(uri: URI): List<HttpCookie> = memory.get(uri)
		override fun getCookies(): List<HttpCookie> = memory.cookies
		override fun getURIs(): List<URI> = memory.urIs

		override fun remove(uri: URI?, cookie: HttpCookie): Boolean = memory.remove(uri, cookie).also {
			expiries.remove(cookie)
			uris.remove(cookie)
			save()
		}

		override fun removeAll(): Boolean = memory.removeAll().also {
			expiries.clear()
			uris.clear()
			save()
		}

		private fun save() {
			val target = file ?: return
			val now = System.currentTimeMillis()
			val lines = memory.cookies.mapNotNull { cookie ->
				val expiry = expiries[cookie] ?: return@mapNotNull null
				val uri = uris[cookie] ?: return@mapNotNull null
				if (expiry <= now) null else "$uri\t$expiry\t${setCookieLine(cookie)}"
			}
			target.writeText(lines.joinToString("\n"))
		}

		/** The cookie as a `Set-Cookie` value `HttpCookie.parse` reads back. */
		private fun setCookieLine(cookie: HttpCookie) = buildString {
			append("${cookie.name}=${cookie.value}")
			cookie.domain?.let { append("; Domain=$it") }
			cookie.path?.let { append("; Path=$it") }
			if (cookie.secure) append("; Secure")
			if (cookie.isHttpOnly) append("; HttpOnly")
		}
	}
}
