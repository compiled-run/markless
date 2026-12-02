package dev.markless.mobile.view

import android.app.Activity
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Insets
import android.graphics.drawable.ColorDrawable
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.os.SystemClock
import android.text.SpannableString
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.view.ContextThemeWrapper
import android.view.Gravity
import android.view.MenuItem
import android.view.MotionEvent
import android.view.inputmethod.InputMethodManager
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.widget.EditText
import android.widget.FrameLayout
import dev.markless.mobile.core.AppPayload
import dev.markless.mobile.core.FOCUS_INTO_VIEW
import dev.markless.mobile.core.Payload
import dev.markless.mobile.core.jsonNumber
import dev.markless.mobile.core.jsonString
import dev.markless.mobile.style.StyleExport
import java.io.File
import kotlin.math.roundToInt

/**
 * An Activity that shows one Markless component: override [payloadBytes], and [styleExportBytes] to apply Dragon's styles
 * (a page's own export, or for an app payload the app's `markless.native-app-style/0` file).
 * For an app payload (`markless.native-app/0`) each instance is one screen of the task's back stack: links start the next
 * screen's activity, and the system back button and gesture finish this one, so the screen below shows as it was left.
 */
abstract class MarklessActivity : Activity() {
	lateinit var host: MarklessHost
		private set

	/** The page's scroll view, once [show] built it. */
	private var pageView: PageScrollView? = null

	/**
	 * A screen the system destroyed and builds again gives its page scroll back, as a browser restores it on back: waiting until the
	 * page is tall enough to hold it (its content may load after the first frame), or settled once given back or once a finger scrolls.
	 */
	private sealed interface ScrollRestore {
		data class Waiting(val x: Int, val y: Int) : ScrollRestore

		data object Settled : ScrollRestore
	}

	private var scrollRestore: ScrollRestore = ScrollRestore.Settled

	private fun scrollRestoreMoved(next: ScrollRestore) {
		check((scrollRestore is ScrollRestore.Waiting) == (next is ScrollRestore.Settled)) { "page scroll restore cannot move from $scrollRestore to $next" }
		scrollRestore = next
	}

	/** Gives the waiting scroll back once the page can scroll that far. */
	private fun restoreScroll() {
		val waiting = scrollRestore as? ScrollRestore.Waiting ?: return
		val page = pageView ?: return
		val content = page.getChildAt(0) ?: return
		val reach = content.height - (page.height - page.paddingTop - page.paddingBottom)
		if (reach < waiting.y) return
		page.scrollTo(waiting.x, waiting.y)
		scrollRestoreMoved(ScrollRestore.Settled)
	}

	override fun onSaveInstanceState(outState: Bundle) {
		super.onSaveInstanceState(outState)
		val page = pageView ?: return
		val waiting = scrollRestore as? ScrollRestore.Waiting
		outState.putInt(SCROLL_X, waiting?.x ?: page.scrollX)
		outState.putInt(SCROLL_Y, waiting?.y ?: page.scrollY)
	}

	/** A touch that starts outside the focused text field takes its focus and keyboard away, as a tap elsewhere does on the web. */
	// Pointer events reach the runtime before the views, so a press is reported before the click it ends in.
	override fun dispatchTouchEvent(e: MotionEvent): Boolean {
		val pressedLong = ::host.isInitialized && host.touch(e)
		if (e.actionMasked == MotionEvent.ACTION_DOWN && ::host.isInitialized) host.focusedField()?.let { field ->
			val at = IntArray(2).also { field.getLocationOnScreen(it) }
			val inside = e.rawX >= at[0] && e.rawX < at[0] + field.width && e.rawY >= at[1] && e.rawY < at[1] + field.height
			if (!inside) {
				// The window takes the focus itself: offered to its views first, it would land on the first focusable one, maybe this field.
				(window.decorView as ViewGroup).apply {
					isFocusableInTouchMode = true
					descendantFocusability = ViewGroup.FOCUS_BEFORE_DESCENDANTS
					requestFocus()
					descendantFocusability = ViewGroup.FOCUS_AFTER_DESCENDANTS
				}
				(getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(field.windowToken, 0)
			}
		}
		// After a long press the lift is not a tap, as in Chrome: the views see the gesture cancelled.
		if (pressedLong && e.actionMasked == MotionEvent.ACTION_UP) {
			val cancel = MotionEvent.obtain(e).apply { action = MotionEvent.ACTION_CANCEL }
			try {
				return super.dispatchTouchEvent(cancel)
			} finally {
				cancel.recycle()
			}
		}
		return super.dispatchTouchEvent(e)
	}

	abstract fun payloadBytes(): ByteArray

	open fun styleExportBytes(): ByteArray? = null

	/** A file the app style's index names: one route's styles, read when a screen of that route opens. */
	open fun styleFileBytes(path: String): ByteArray = throw MarklessHostError("this app carries no style file $path")

	/** Whether a screen whose page has a script starts the engine once its first frame is up and the main loop is idle. */
	open val warmsScriptEngine: Boolean get() = true

	override fun onDestroy() {
		if (::host.isInitialized) host.stopTimersAndRequests()
		super.onDestroy()
	}

	/** Where device values come from and device calls go; the phone's own by default. */
	open val device: NativeDevice by lazy { PlatformDevice(this) }

	override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
		super.onRequestPermissionsResult(requestCode, permissions, grantResults)
		device.permissionsAnswered(requestCode)
	}

	override fun onResume() {
		super.onResume()
		device.resumed()
		// Shown again after Back: the app-wide and storage cells a screen above changed reach this one.
		if (::host.isInitialized) host.apply(host.runtime.resume())
	}

	/** The file input whose picker is open. */
	internal var picking: FileInputView? = null

	override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
		super.onActivityResult(requestCode, resultCode, data)
		if (requestCode == FileInputView.PICK_REQUEST) {
			picking?.answered(resultCode, data)
			picking = null
			return
		}
		device.activityResult(requestCode)
	}

	/** The path this screen opens at: the `route` extra (Maestro's launch argument, or a link), or a deep link's path. */
	open fun route(): String? = intent.getStringExtra(ROUTE) ?: intent.data?.takeIf { it.host == APP_LINK_HOST }?.path

	/** How deep this screen sits in the stack; the bottom screen has no Up arrow. */
	private val depth get() = intent.getIntExtra(DEPTH, 0)

	/** The params of [route], matched against the payload's route pattern; no route opens a page whose pattern has no params. */
	private fun launchParams(payload: ByteArray): Map<String, String> {
		val route = Payload.decode(payload).route
		val path = route() ?: if (route == null || route.params.isEmpty()) return emptyMap() else throw MarklessHostError("launched with no route; this payload is the page at ${route.pattern}")
		if (route == null) throw MarklessHostError("launched at $path, but the payload is not a page")
		return route.match(path) ?: throw MarklessHostError("launched at $path, which does not match ${route.pattern}")
	}

	/** When this screen's onCreate began, on the uptime clock the process start time is read on. */
	private var createdAt = 0L

	override fun onCreate(savedInstanceState: Bundle?) {
		createdAt = SystemClock.uptimeMillis()
		WorkCounts.writeFor(this)
		val bytes = payloadBytes()
		val app = AppPayload.decodeOrNull(bytes)
		if (app == null) {
			super.onCreate(savedInstanceState)
			open(launchParams(bytes))
			return
		}
		isApp = true
		setTheme(APP_THEME)
		super.onCreate(savedInstanceState)
		if (!app.navigationBar) actionBar?.hide()
		followAppearance(resources.configuration)
		val path = route() ?: "/"
		val stack = app.backStack(path)
		if (!intent.hasExtra(DEPTH) && stack.size > 1) {
			val screens = stack.mapIndexed { index, prefix -> screen(prefix, index) }
			screens[0].addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
			startActivities(screens.toTypedArray())
			finish()
			overridePendingTransition(0, 0)
			return
		}
		if (savedInstanceState?.containsKey(SCROLL_Y) == true) scrollRestoreMoved(ScrollRestore.Waiting(savedInstanceState.getInt(SCROLL_X), savedInstanceState.getInt(SCROLL_Y)))
		val (route, params) = app.match(path) ?: throw MarklessHostError("$path is not a route of this app")
		val styles = styleExportBytes()?.let { StyleExport.openApp(it, read = ::styleFileBytes) }
		for (pattern in styles?.patterns ?: emptySet()) if (app.routes.none { it.route.pattern == pattern }) throw MarklessHostError("the app style has styles for $pattern, which is not a route of this app")
		show(MarklessHost(this, route.page, styles?.route(route.route.pattern), params = params, device = device, search = intent.getStringExtra(SEARCH) ?: ""))
		title = host.runtime.title() ?: ""
		host.onTitle = { title = it }
		host.onNavigate = { entry ->
			startActivity(screen(AppPayload.path(entry.route, entry.params), if (entry.replace) depth else depth + 1).putExtra(SEARCH, entry.search))
			if (entry.replace) finish()
		}
		actionBar?.setDisplayHomeAsUpEnabled(depth > 0)
	}

	override fun onConfigurationChanged(newConfig: Configuration) {
		super.onConfigurationChanged(newConfig)
		if (isApp) followAppearance(newConfig)
		if (::host.isInitialized) host.configurationChanged(newConfig)
	}

	override fun onOptionsItemSelected(item: MenuItem): Boolean {
		if (item.itemId != android.R.id.home) return super.onOptionsItemSelected(item)
		finish()
		return true
	}

	/** An app payload's screen, which has an action bar; a single page has none. */
	private var isApp = false

	/** The text colour of the action bar in the current appearance; null outside an app. */
	private var barText: Int? = null

	private fun themeBackground(): Int =
		obtainStyledAttributes(intArrayOf(android.R.attr.colorBackground)).let { a -> a.getColor(0, 0).also { a.recycle() } }

	/**
	 * The action bar and status bar icons follow the appearance as iOS's bar does. The activity handles uiMode itself (a rebuild
	 * would lose the page's state), so the theme's bar colours are read again from the new configuration and set by hand.
	 */
	private fun followAppearance(configuration: Configuration) {
		val themed = ContextThemeWrapper(createConfigurationContext(configuration), APP_THEME)
		val colors = themed.obtainStyledAttributes(intArrayOf(android.R.attr.colorPrimary, android.R.attr.textColorPrimary))
		val bar = colors.getColor(0, 0)
		val text = colors.getColor(1, 0)
		colors.recycle()
		barText = text
		actionBar?.setBackgroundDrawable(ColorDrawable(bar))
		actionBar?.setHomeAsUpIndicator(themed.obtainStyledAttributes(intArrayOf(android.R.attr.homeAsUpIndicator)).let { a ->
			a.getDrawable(0)?.mutate()?.apply { setTint(text) }.also { a.recycle() }
		})
		title = title
		val light = !isDark(configuration)
		if (Build.VERSION.SDK_INT >= 30) window.insetsController?.setSystemBarsAppearance(
			if (light) WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS else 0,
			WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
		)
	}

	override fun onTitleChanged(title: CharSequence?, color: Int) {
		val text = barText
		if (title == null || text == null) return super.onTitleChanged(title, color)
		val tinted = SpannableString(title.toString())
		tinted.setSpan(ForegroundColorSpan(text), 0, tinted.length, Spanned.SPAN_INCLUSIVE_INCLUSIVE)
		super.onTitleChanged(tinted, color)
	}

	private fun screen(path: String, depth: Int) =
		Intent(this, javaClass).putExtra(ROUTE, path).putExtra(DEPTH, depth).putExtra(LAYOUT_DUMP, layoutDump).putExtra(RELAYOUT_FAULT, intent.flag(RELAYOUT_FAULT))

	/** Launched with the boolean extra [LAYOUT_DUMP]: every shown box is written to markless-layout.json after each layout and journal. */
	private val layoutDump get() = intent.getBooleanExtra(LAYOUT_DUMP, false)

	/**
	 * Every shown box in dp from the page's top left ([page]), with the viewport the page is laid out at, written to
	 * markless-layout.json in the app's external files folder, which adb can read, for a check against the phone's browser.
	 */
	private fun writeLayoutDump(page: View) {
		if (!layoutDump || !::host.isInitialized || !page.isAttachedToWindow) return
		val style = host.style ?: return
		val density = resources.displayMetrics.density.toDouble()
		val nodes = host.shownFrames(page).joinToString(",") { (id, box) -> "[${jsonString(id)},${box.joinToString(",") { jsonNumber(it / density) }}]" }
		val text = "{\"component\":${jsonString(host.payload.component)},\"viewport\":{\"width\":${jsonNumber(style.viewportWidth)},\"height\":${jsonNumber(style.viewportHeight)}},\"scale\":${jsonNumber(density)},\"assignment\":${host.assignment},\"shown\":${host.shown},\"nodes\":[$nodes]}"
		val dir = getExternalFilesDir(null) ?: return
		val partial = File(dir, "markless-layout.json.partial")
		partial.writeText(text)
		partial.renameTo(File(dir, "markless-layout.json"))
	}

	/** Builds the page from scratch with [params] and [search]: one page per payload, so a link names this page's own route. */
	private fun open(params: Map<String, String>, search: String = "") {
		if (::host.isInitialized) host.release()
		show(MarklessHost(this, payloadBytes(), styleExportBytes(), params = params, device = device, search = search))
		host.onNavigate = { entry ->
			if (entry.route != host.payload.route?.pattern) throw MarklessHostError("navigate to ${entry.route}; this app holds only ${host.payload.route?.pattern}")
			open(entry.params, entry.search)
		}
	}

	private fun show(next: MarklessHost) {
		host = next
		// The page's own scroll view, as a browser's viewport: its content starts inside the system bars and scrolls under them.
		val page = PageScrollView(this).apply {
			isFillViewport = true
			clipToPadding = false
			onTake = {
				if (scrollRestore is ScrollRestore.Waiting) scrollRestoreMoved(ScrollRestore.Settled)
				next.scrollTookTouches()
			}
		}
		pageView = page
		val content = object : FrameLayout(this) {
			override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
				val f = host.rootFrame
				if (f == null) super.onLayout(changed, left, top, right, bottom)
				else host.root.layout(f.left, f.top, f.right, f.bottom)
			}

			private val bodyPaint = android.graphics.Paint()

			// body's own background, under the page, where the assignment gives it one.
			override fun dispatchDraw(canvas: android.graphics.Canvas) {
				host.bodyBox?.let { (rect, color) ->
					bodyPaint.color = color
					canvas.drawRect((paddingLeft + rect.left).toFloat(), (paddingTop + rect.top).toFloat(), (paddingLeft + rect.right).toFloat(), (paddingTop + rect.bottom).toFloat(), bodyPaint)
				}
				super.dispatchDraw(canvas)
			}

			override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
				val f = host.rootFrame
				val size = host.pageSize()
				if (f == null || size == null) return super.onMeasure(widthMeasureSpec, heightMeasureSpec)
				host.root.measure(MeasureSpec.makeMeasureSpec(f.width(), MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(f.height(), MeasureSpec.EXACTLY))
				setMeasuredDimension(maxOf(size.first, MeasureSpec.getSize(widthMeasureSpec)), size.second)
				host.stick(page.scrollX, page.scrollY)
			}
		}
		page.setOnScrollChangeListener { _, x, y, _, _ -> host.stick(x, y) }
		// Chrome's chin over the gesture bar: the page's background there, not the page scrolled under its bottom-fixed boxes.
		val chin = View(this).apply { setBackgroundColor(host.canvasColor ?: themeBackground()) }
		var bars = Insets.NONE
		page.setOnApplyWindowInsetsListener { v, insets ->
			bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
			val keyboard = insets.getInsets(WindowInsets.Type.ime()).bottom
			// The keyboard takes the bottom of the screen, as it shrinks a phone browser's viewport; the page ends above it.
			v.setPadding(bars.left, bars.top, bars.right, if (keyboard > 0) 0 else bars.bottom)
			(v.layoutParams as FrameLayout.LayoutParams).let { lp -> if (lp.bottomMargin != keyboard) { lp.bottomMargin = keyboard; v.layoutParams = lp } }
			val chinHeight = if (keyboard > 0) 0 else bars.bottom
			(chin.layoutParams as? FrameLayout.LayoutParams)?.let { lp -> if (lp.height != chinHeight) { lp.height = chinHeight; chin.layoutParams = lp } }
			insets
		}
		// As a phone browser does once the keyboard is up: the focused field is scrolled into what the keyboard leaves shown.
		page.addOnLayoutChangeListener { _, _, _, _, bottom, _, _, _, oldBottom -> if (bottom != oldBottom) host.focusedField()?.let { host.bringIntoView(it, FOCUS_INTO_VIEW) } }
		content.addView(host.root, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
		page.addView(content, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
		content.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> page.post(::restoreScroll) }
		host.canvasColor?.let(page::setBackgroundColor)
		host.onCanvas = { color ->
			page.setBackgroundColor(color)
			chin.setBackgroundColor(color)
			content.invalidate()
		}
		// With Dragon's plan the page lays out at the area inside the bars before it is measured: at first show and after a rotation.
		// The keyboard leaves that layout viewport as it is, as Chrome's does (interactive-widget=resizes-visual): only what the
		// page shows shrinks, and the page scrolls under it.
		val screen = object : FrameLayout(this) {
			/** The width and height of the area inside the bars with no keyboard up, which the page lays out at. */
			private var layoutViewport: Pair<Int, Int>? = null

			override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
				val width = MeasureSpec.getSize(widthMeasureSpec) - bars.left - bars.right
				val shown = MeasureSpec.getSize(heightMeasureSpec) - bars.top - bars.bottom
				val keyboard = Build.VERSION.SDK_INT >= 30 && rootWindowInsets?.isVisible(WindowInsets.Type.ime()) == true
				val height = layoutViewport?.takeIf { keyboard && it.first == width }?.second ?: shown.also { layoutViewport = width to it }
				host.layOutAt(width, height)
				super.onMeasure(widthMeasureSpec, heightMeasureSpec)
			}
		}
		screen.addView(page, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
		screen.addView(chin, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, Gravity.BOTTOM))
		setContentView(screen)
		if (layoutDump) {
			screen.viewTreeObserver.addOnGlobalLayoutListener { writeLayoutDump(content) }
			val journaled = host.onJournal
			host.onJournal = { journal ->
				journaled?.invoke(journal)
				content.post { writeLayoutDump(content) }
			}
		}
		if (!firstFrameLogged) logFirstFrame(page)
		if (warmsScriptEngine) host.warmScriptWhenIdle()
		if (host.style != null) page.post { android.util.Log.i(MarklessHost.TAG, "frames max gap ${host.frameDeviation()} device px") }
	}

	private var firstFrameLogged = false

	/** Logs `first frame <ms> ms` when the page first draws: from this screen's onCreate, and from the process start. */
	private fun logFirstFrame(page: View) {
		firstFrameLogged = true
		val drawn = object : ViewTreeObserver.OnDrawListener {
			var seen = false
			override fun onDraw() {
				if (seen) return
				seen = true
				val now = SystemClock.uptimeMillis()
				android.util.Log.i(MarklessHost.TAG, "first frame ${now - createdAt} ms from onCreate, ${now - Process.getStartUptimeMillis()} ms from process start")
				// A draw listener cannot remove itself while the draw runs.
				page.post { page.viewTreeObserver.takeIf { it.isAlive }?.removeOnDrawListener(this) }
			}
		}
		page.viewTreeObserver.addOnDrawListener(drawn)
	}

	fun contentRoot(): View = host.root

	companion object {
		/** The system's own theme, light or dark with the device. */
		private val APP_THEME = if (Build.VERSION.SDK_INT >= 29) android.R.style.Theme_DeviceDefault_DayNight else android.R.style.Theme_Material_Light
		const val ROUTE = "route"
		const val LAYOUT_DUMP = "markless-layout-dump"
		/** The planted fault every screen of the app launches with, which a speed budget must fail. */
		const val RELAYOUT_FAULT = "markless-fault-relayout"
		const val DEPTH = "markless.depth"
		/** The query an app screen opens with, from the navigation that opened it. */
		const val SEARCH = "markless.search"
		/** A deep link's host: `markless-proof://app/<path>`; a test build's device links use another. */
		const val APP_LINK_HOST = "app"
		private const val SCROLL_X = "markless.scrollX"
		private const val SCROLL_Y = "markless.scrollY"
	}
}
