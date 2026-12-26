package dev.markless.mobile.view

import android.content.Context
import dev.markless.mobile.core.CookieJar
import java.io.File

/** The app's one cookie jar, which fetch and every WebSocket share; its lasting cookies live in the app's files folder. */
internal object ScriptCookies {
	private var jar: CookieJar? = null

	@Synchronized
	fun jar(context: Context): CookieJar = jar ?: CookieJar(File(context.applicationContext.filesDir, "markless-cookies")).also { jar = it }
}
