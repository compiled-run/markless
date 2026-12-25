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
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.widget.FrameLayout
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import dev.markless.mobile.core.AppPayload
import dev.markless.mobile.core.FOCUS_INTO_VIEW
import dev.markless.mobile.core.JournalEntry
import dev.markless.mobile.core.Node
import dev.markless.mobile.core.Payload
import dev.markless.mobile.core.jsonNumber
import dev.markless.mobile.core.jsonString
import dev.markless.mobile.style.AppStyle
import dev.markless.mobile.style.StyleExport
import java.io.File
import kotlin.math.roundToInt

/**
 * An Activity that shows one Markless component: override [payloadBytes], and [styleExportBytes] to apply Dragon's styles
 * (a page's own export, or for an app payload the app's `markless.native-app-style/0` file).
 * For an app payload (`markless.native-app/0`) one instance holds the app's back stack of pages: a link opens the next page in
 * it, and the system back button and gesture leave the shown page, so the page below shows as it was left.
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
		if (pages.isEmpty()) return
		val scrolls = pages.map(::scrollOf)
		outState.putStringArray(STACK_PATHS, pages.map { it.path }.toTypedArray())
		outState.putStringArray(STACK_SEARCHES, pages.map { it.search }.toTypedArray())
		outState.putIntArray(STACK_DEPTHS, pages.map { it.depth }.toIntArray())
		outState.putIntArray(STACK_SCROLL_X, scrolls.map { it.first }.toIntArray())
		outState.putIntArray(STACK_SCROLL_Y, scrolls.map { it.second }.toIntArray())
	}

	/** A page's scroll as a rebuilt page gives it back: still waiting to be given back, as it is, or as it was saved. */
	private fun scrollOf(page: Page): Pair<Int, Int> {
		val waiting = scrollRestore as? ScrollRestore.Waiting
		if (page === pages.last() && waiting != null) return waiting.x to waiting.y
		page.view?.let { return it.scrollX to it.scrollY }
		return page.savedScroll ?: (0 to 0)
	}

	/** A touch that starts outside the focused text field takes its focus and keyboard away, as a tap elsewhere does on the web. */
	// Pointer events reach the runtime before the views, so a press is reported before the click it ends in.
	override fun dispatchTouchEvent(e: MotionEvent): Boolean {
		val pressedLong = ::host.isInitialized && host.touch(e)
		if (e.actionMasked == MotionEvent.ACTION_DOWN && ::host.isInitialized) host.focusedField()?.let { window.blurFieldOutside(e, it) }
		// After a long press the lift is not a tap, as in Chrome: the views see the gesture cancelled.
		val taken = if (pressedLong && e.actionMasked == MotionEvent.ACTION_UP) {
			val cancel = MotionEvent.obtain(e).apply { action = MotionEvent.ACTION_CANCEL }
			try {
				super.dispatchTouchEvent(cancel)
			} finally {
				cancel.recycle()
			}
		} else super.dispatchTouchEvent(e)
		if (::host.isInitialized) host.touchDelivered(e)
		return taken
	}

	abstract fun payloadBytes(): ByteArray

	open fun styleExportBytes(): ByteArray? = null

	/** A file the app style's index names: one route's styles, read when a screen of that route opens. */
	open fun styleFileBytes(path: String): ByteArray = throw MarklessHostError("this app carries no style file $path")

	/** Whether a screen whose page has a script starts the engine once its first frame is up and the main loop is idle. */
	open val warmsScriptEngine: Boolean get() = true

	override fun onDestroy() {
		if (pages.isEmpty()) { if (::host.isInitialized) host.stopTimersAndRequests() }
		else for (page in pages) page.host?.stopTimersAndRequests()
		super.onDestroy()
	}

	/** A new page's device, where its device values come from and its calls go; the phone's own by default. Each page has its own. */
	open fun pageDevice(): NativeDevice = PlatformDevice(this)

	private var shownDevice: NativeDevice? = null

	/** The shown page's device. */
	val device: NativeDevice get() = shownDevice ?: pageDevice().also { shownDevice = it }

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
			// A fresh task holding the route's prefixes as the pages under it, as a browser's history would after visiting each.
			startActivity(screen(path, stack.size - 1).putExtra(BACK_STACK, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
			finish()
			overridePendingTransition(0, 0)
			return
		}
		val styles = appStyles.getOrPut(javaClass) {
			styleExportBytes()?.let {
				StyleExport.openApp(it, decoding = { WorkCounts.count(WorkCounts.Work.StyleFiles) }, read = ::styleFileBytes)
			}
		}
		for (pattern in styles?.patterns ?: emptySet()) if (app.routes.none { it.route.pattern == pattern }) throw MarklessHostError("the app style has styles for $pattern, which is not a route of this app")
		appPages = app to styles
		val saved = savedInstanceState?.getStringArray(STACK_PATHS)
		if (saved != null) {
			val searches = savedInstanceState.getStringArray(STACK_SEARCHES) ?: throw MarklessHostError("the saved page stack has no queries")
			val depths = savedInstanceState.getIntArray(STACK_DEPTHS) ?: throw MarklessHostError("the saved page stack has no depths")
			val xs = savedInstanceState.getIntArray(STACK_SCROLL_X) ?: throw MarklessHostError("the saved page stack has no scroll")
			val ys = savedInstanceState.getIntArray(STACK_SCROLL_Y) ?: throw MarklessHostError("the saved page stack has no scroll")
			saved.forEachIndexed { k, at -> pages.add(Page(at, searches[k], depths[k]).apply { savedScroll = xs[k] to ys[k] }) }
		} else if (intent.getBooleanExtra(BACK_STACK, false)) stack.forEachIndexed { k, prefix -> pages.add(Page(prefix, "", k)) }
		else pages.add(Page(path, intent.getStringExtra(SEARCH) ?: "", depth))
		backFollowsStack()
		build(pages.last())
	}

	/**
	 * One page of an app's back stack, all in this activity as a browser keeps one document's history: where it opened, and once
	 * built, its host, views and device. A page under the shown one keeps running as it was left, as a covered activity did; one
	 * the system rebuilt after the process was killed is built again, at its saved scroll, when back reaches it.
	 */
	private class Page(val path: String, val search: String, val depth: Int) {
		var host: MarklessHost? = null
		var device: NativeDevice? = null
		var screen: View? = null
		var view: PageScrollView? = null
		var title: CharSequence = ""
		/** The configuration the page last saw, so one that changed while it was covered reaches it when it shows. */
		var configuration: Configuration? = null
		/** The scroll a page rebuilt after the process was killed gives back; null once built. */
		var savedScroll: Pair<Int, Int>? = null
	}

	/** The app's pages, bottom first; the last one shows. Empty for a single page's activity. */
	private val pages = ArrayList<Page>()

	private var appPages: Pair<AppPayload, AppStyle?>? = null

	/** The shown page's whole view tree, which [show] put in [frame]. */
	private var shownScreen: View? = null

	/** The content view the shown page's screen sits in; views a subclass adds to the content after it stay above every page. */
	private val frame: FrameLayout by lazy {
		FrameLayout(this).also {
			it.setOnApplyWindowInsetsListener { v, insets -> frameInsets = insets; v.onApplyWindowInsets(insets) }
			setContentView(it)
		}
	}

	/** The insets [frame] last received, inside the title bar; the window sends them again only when they change. */
	private var frameInsets: WindowInsets? = null

	/** Builds [page] and shows it as the top of the stack. */
	private fun build(page: Page) {
		val (app, styles) = appPages ?: throw MarklessHostError("only an app's activity builds pages")
		val (route, params) = app.match(page.path) ?: throw MarklessHostError("${page.path} is not a route of this app")
		val device = page.device ?: pageDevice().also { page.device = it }
		shownDevice = device
		page.savedScroll?.let { (x, y) -> scrollRestoreMoved(ScrollRestore.Waiting(x, y)) }
		page.savedScroll = null
		val layers = FrameLayout(this)
		val opened = MarklessHost(this, route.page, styles?.route(route.route.pattern), params = params, device = device, search = page.search, layers = layers)
		page.host = opened
		show(opened, layers)
		page.screen = shownScreen
		page.view = pageView
		page.configuration = Configuration(resources.configuration)
		page.title = opened.runtime.title() ?: ""
		title = page.title
		opened.onTitle = { page.title = it; if (pages.lastOrNull() === page) title = it }
		opened.onNavigate = { entry -> navigate(page, entry) }
		device.shown()
		actionBar?.setDisplayHomeAsUpEnabled(page.depth > 0)
	}

	/**
	 * [from] navigates: the next page opens on top of the stack, as `startActivity` from any page's activity put it on top of the
	 * task. A replace removes [from] itself, wherever it is, as its activity finished.
	 */
	private fun navigate(from: Page, entry: JournalEntry.Navigate) {
		val at = pages.indexOf(from)
		if (at < 0) return
		if (scrollRestore is ScrollRestore.Waiting) scrollRestoreMoved(ScrollRestore.Settled)
		val top = pages.last()
		if (entry.replace) {
			pages.removeAt(at)
			if (from === top) from.host?.let(::leave) else from.host?.stopTimersAndRequests()
		}
		if (pages.lastOrNull() === top) cover(top)
		pages.add(Page(AppPayload.path(entry.route, entry.params), entry.search, if (entry.replace) from.depth else from.depth + 1))
		// Before the page is built, so a dialog it opens with takes back first.
		backFollowsStack()
		build(pages.last())
		// As the new page's activity resumed once it was created.
		device.resumed()
		host.apply(host.runtime.resume())
	}

	/** [page] leaves the screen under a page opened on top; the keyboard goes, as it does when another activity opens. */
	private fun cover(page: Page) {
		val host = page.host ?: return
		host.covered()
		(getSystemService(INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).hideSoftInputFromWindow(window.decorView.windowToken, 0)
	}

	/**
	 * Shows [screen] in [frame], with the window's bars and keyboard as they are now. The other pages' screens stay there hidden, as
	 * a covered activity kept its views; a gone page's screen leaves once [screen] has drawn, since taking a page's views off the
	 * window costs about 50 ms (check-in's new check-in page).
	 */
	private fun place(screen: View) {
		val kept = pages.mapNotNullTo(HashSet()) { it.screen }
		val gone = ArrayList<View>()
		for (i in 0 until frame.childCount) {
			val child = frame.getChildAt(i)
			if (child === screen) continue
			child.visibility = View.GONE
			if (child !in kept) gone.add(child)
		}
		if (screen.parent === frame) screen.visibility = View.VISIBLE
		else frame.addView(screen, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
		// The window dispatched its insets before this screen was in it; the first page gets them when the window first lays out.
		frameInsets?.let { screen.dispatchApplyWindowInsets(WindowInsets(it)) }
		if (gone.isNotEmpty()) afterDraw(screen) { for (view in gone) frame.removeView(view) }
	}

	/** Runs [then] once, after [view] next draws. */
	private fun afterDraw(view: View, then: () -> Unit) {
		view.viewTreeObserver.addOnDrawListener(object : ViewTreeObserver.OnDrawListener {
			var posted = false

			override fun onDraw() {
				if (posted) return
				posted = true
				// A draw listener can't be removed while the tree draws.
				view.post {
					view.viewTreeObserver.removeOnDrawListener(this)
					then()
				}
			}
		})
	}

	/** The shown page is gone, as its finished activity was: nothing of it stays on the screen, and its timers and requests stop. */
	private fun leave(host: MarklessHost) {
		host.covered()
		host.stopTimersAndRequests()
	}

	/** Back from the shown page: it is gone, and the page under it shows as it was left (or is built again, after the process was killed). */
	private fun back() {
		if (scrollRestore is ScrollRestore.Waiting) scrollRestoreMoved(ScrollRestore.Settled)
		pages.removeAt(pages.lastIndex).host?.let(::leave)
		val page = pages.last()
		val shown = page.host
		if (shown == null) {
			backFollowsStack()
			build(page)
		} else {
			host = shown
			pageView = page.view
			shownScreen = page.screen
			val device = page.device ?: throw MarklessHostError("a built page has no device")
			shownDevice = device
			val screen = page.screen ?: throw MarklessHostError("a built page has no screen")
			place(screen)
			title = page.title
			actionBar?.setDisplayHomeAsUpEnabled(page.depth > 0)
			backFollowsStack()
			shown.uncovered()
			device.shown()
			val now = resources.configuration
			if (page.configuration?.diff(now) != 0) shown.configurationChanged(now)
			page.configuration = Configuration(now)
		}
		// As the activity under a finished one resumed: its device looks again, and app-wide and storage cells changed above reach it.
		device.resumed()
		host.apply(host.runtime.resume())
	}

	private val backToBelow: Any? = if (Build.VERSION.SDK_INT >= 33) OnBackInvokedCallback { back() } else null

	/** The system back button and gesture go back a page while one is under the shown page, and leave the app at the bottom. */
	private fun backFollowsStack() {
		if (Build.VERSION.SDK_INT < 33) return
		val callback = backToBelow as OnBackInvokedCallback
		onBackInvokedDispatcher.unregisterOnBackInvokedCallback(callback)
		if (pages.size > 1) onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, callback)
	}

	// Below API 33 the system back reaches the activity here.
	@Suppress("OVERRIDE_DEPRECATION", "DEPRECATION")
	override fun onBackPressed() {
		if (pages.size > 1) back() else super.onBackPressed()
	}

	override fun onConfigurationChanged(newConfig: Configuration) {
		super.onConfigurationChanged(newConfig)
		if (isApp) followAppearance(newConfig)
		if (::host.isInitialized) host.configurationChanged(newConfig)
		pages.lastOrNull()?.configuration = Configuration(newConfig)
	}

	override fun onOptionsItemSelected(item: MenuItem): Boolean {
		if (item.itemId != android.R.id.home) return super.onOptionsItemSelected(item)
		if (pages.size > 1) back() else finish()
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

	/**
	 * A page's screen: its scroll view and the chin. With Dragon's plan the page lays out at the area inside
	 * the bars before it is measured: at first show and after a rotation. The keyboard leaves that layout viewport as it is, as
	 * Chrome's does (interactive-widget=resizes-visual): only what the page shows shrinks, and the page scrolls under it.
	 */
	private inner class PageScreen : FrameLayout(this@MarklessActivity) {
		/** The system bars and cutout, as the page's scroll view last received them. */
		var bars: Insets = Insets.NONE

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

	/** Shows [next] in [layers], beside its top layers: a layer added in the screen itself would measure it and lay the page out again. */
	private fun show(next: MarklessHost, layers: FrameLayout = FrameLayout(this)) {
		host = next
		val screen = PageScreen()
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
		page.setOnApplyWindowInsetsListener { v, insets ->
			val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()).also { screen.bars = it }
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
		screen.addView(page, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
		screen.addView(chin, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, Gravity.BOTTOM))
		// Under any top layer the page opened with, which the host put in the layers while it was built.
		layers.addView(screen, 0, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
		place(layers)
		shownScreen = layers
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
		warmWhenIdle(page)
		if (layoutDump && host.style != null) page.post { android.util.Log.i(MarklessHost.TAG, "frames max gap ${host.frameDeviation()} device px") }
	}

	/**
	 * Once per process, after the first page draws, does one item per idle pass of what a later page's touch would otherwise pay:
	 * the first radio or checkbox (about 11 ms: classes, theme drawable), each system face the styles name (7 to 11 ms to load)
	 * and each route's styles, in the app's route order (3 to 11 ms to decode).
	 */
	private fun warmWhenIdle(page: View) {
		if (warmed) return
		warmed = true
		val work = ArrayDeque<() -> Unit>()
		val pages = appPages?.first?.routes?.map { it.page } ?: listOf(host.payload)
		val types = pages.flatMapTo(HashSet()) { p -> p.nodes.mapNotNull { n -> (n as? Node.Element)?.takeIf { it.element == "input" }?.attributes?.get("type") } }
		if ("radio" in types) work.add { android.widget.RadioButton(this) }
		if ("checkbox" in types) work.add { android.widget.CheckBox(this) }
		host.style?.systemFaces?.takeIf { it.isNotEmpty() }?.let { faces ->
			val fonts = SystemFonts(faces, AssetFonts(this))
			for (id in faces.keys) work.add { fonts.typeface(id) }
		}
		appPages?.second?.let { styles -> for (pattern in styles.patterns) work.add { styles.ahead(pattern) } }
		if (work.isEmpty()) return
		page.viewTreeObserver.addOnDrawListener(object : ViewTreeObserver.OnDrawListener {
			var seen = false
			override fun onDraw() {
				if (seen) return
				seen = true
				// A draw listener cannot remove itself while the draw runs.
				page.post { page.viewTreeObserver.takeIf { it.isAlive }?.removeOnDrawListener(this) }
				android.os.Looper.myQueue().addIdleHandler {
					work.removeFirst()()
					work.isNotEmpty()
				}
			}
		})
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
		/** Each app's styles, opened by its first screen: a later screen of a route decodes nothing, as on iOS. */
		private val appStyles = HashMap<Class<*>, AppStyle?>()
		/** Whether this process has started [warmWhenIdle]'s work. */
		private var warmed = false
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
		/** Started for a deep link: the pages under the route are its prefixes. */
		private const val BACK_STACK = "markless.backStack"
		private const val STACK_PATHS = "markless.stack.paths"
		private const val STACK_SEARCHES = "markless.stack.searches"
		private const val STACK_DEPTHS = "markless.stack.depths"
		private const val STACK_SCROLL_X = "markless.stack.scrollX"
		private const val STACK_SCROLL_Y = "markless.stack.scrollY"
	}
}
