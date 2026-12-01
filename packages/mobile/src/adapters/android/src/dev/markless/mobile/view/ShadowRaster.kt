package dev.markless.mobile.view

import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
import dev.markless.mobile.style.ShadowBox
import dev.markless.mobile.style.ShadowPaint
import dev.markless.mobile.style.ShadowStretch
import java.lang.reflect.InvocationTargetException
import java.nio.ByteBuffer
import java.util.concurrent.Executors

/** A shadow layer as a premultiplied bitmap at a device px offset from the box's top-left; null when nothing shows. */
typealias ShadowBitmap = Triple<Bitmap, Int, Int>

/**
 * Dragon's translated paint-shadow.ts (its *Over layers: each shadow blitted onto the backdrop as Chrome blits it) and paint-radius.ts,
 * found by name as the plan layout is: the app links them when it is built with Dragon's engine.
 */
internal class ShadowRaster private constructor() {
	private fun type(name: String): Class<*> = Class.forName("dev.dragon.layout.$name")
	private val d = java.lang.Double.TYPE
	private val z = java.lang.Boolean.TYPE
	private val list = ArrayList::class.java
	private val roundedShape = type("PaintRadiusKt").getMethod("paintRadius_roundedShape", d, d, d, d, d, d, list, list, d, type("RadiusFaults"))
	private val outerOver = type("PaintShadowKt").getMethod("paintShadow_outerShadowLayerOver", d, d, d, d, list, z, list, d, type("ShadowFaults"), list)
	private val insetOver = type("PaintShadowKt").getMethod("paintShadow_insetShadowLayerOver", d, d, d, d, list, list, list, d, type("ShadowFaults"), list)
	private val radiusLength = type("RadiusLength").getConstructor(z, d)
	private val shadowInput = type("ShadowInput").getConstructor(z, d, d, d, d, d, d, d, d)
	private val backdropFill = type("BackdropFill").getConstructor(d, d, d, d, list, d, d, d, d)
	private val radiusFaults = type("RadiusFaults").getConstructor(z, z).newInstance(false, false)
	private val shadowFaults = type("ShadowFaults").getConstructor(z, z, z).newInstance(false, false, false)
	private val layer = type("ShadowLayer")
	private val layerEdges = listOf("getLeft", "getTop", "getRight", "getBottom").map { layer.getMethod(it) }
	private val layerRgba = layer.getMethod("getRgba")

	private fun call(f: java.lang.reflect.Method, vararg args: Any): Any = try {
		f.invoke(null, *args)
	} catch (e: InvocationTargetException) {
		throw e.cause ?: e
	}

	@Suppress("UNCHECKED_CAST")
	private fun shape(b: ShadowBox, dpr: Double): List<Double> = call(
		roundedShape, b.edges[0], b.edges[1], b.edges[2], b.edges[3], b.size[0], b.size[1], ArrayList(b.borders),
		ArrayList(b.radii.map { (percent, value) -> radiusLength.newInstance(percent, value) }), dpr, radiusFaults,
	) as List<Double>

	private fun fill(b: ShadowBox, radii: List<Double>, e: List<Double> = b.edges): Any = backdropFill.newInstance(
		e[0], e[1], e[2], e[3], ArrayList(radii.subList(0, 8)), b.background.r.toDouble(), b.background.g.toDouble(),
		b.background.b.toDouble(), b.background.alpha.toDouble(),
	)

	/** The outer and the inset shadow layers. */
	fun raster(p: ShadowPaint): Pair<ShadowBitmap?, ShadowBitmap?> {
		val own = shape(p.box, p.dpr)
		val fillRadii = p.backdrop.map { shape(it, p.dpr) }
		val backdrop = p.backdrop.zip(fillRadii) { b, r -> fill(b, r) }
		val shadows = ArrayList(p.shadows.map { shadowInput.newInstance(it.inset, it.x, it.y, it.blur, it.spread, it.color.r.toDouble(), it.color.g.toDouble(), it.color.b.toDouble(), it.color.alpha.toDouble()) })
		val e = p.box.edges
		val radii = own.subList(0, 8)
		// A box larger than its corners rasters a small box with the same corners, stretched (ShadowStretch says when it is exact).
		val plan = if (!p.hasOuter) null else ShadowStretch.plan(e, radii, p.shadows, p.dpr, p.backdrop.zip(fillRadii) { b, r -> b.edges to r.subList(0, 8) })
		val outer = when {
			!p.hasOuter -> null
			plan != null -> {
				val s = plan.edges
				val moved = p.backdrop.indices.map { fill(p.backdrop[it], fillRadii[it], plan.backdrop[it]) }
				bitmap(call(outerOver, s[0], s[1], s[2], s[3], ArrayList(radii), p.box.background.alpha == 255, shadows, p.dpr, shadowFaults, ArrayList(moved)), e, plan)
			}
			else -> bitmap(call(outerOver, e[0], e[1], e[2], e[3], ArrayList(radii), p.box.background.alpha == 255, shadows, p.dpr, shadowFaults, ArrayList(backdrop)), e)
		}
		val inset = if (!p.hasInset) null else bitmap(call(insetOver, e[0], e[1], e[2], e[3], ArrayList(p.box.borders), ArrayList(own.subList(8, 16)), shadows, p.dpr, shadowFaults, ArrayList(backdrop + fill(p.box, own))), e)
		return outer to inset
	}

	/** A layer as a bitmap at its offset from the box; a small box's layer stretched to its box when [stretch] is given. */
	@Suppress("UNCHECKED_CAST")
	private fun bitmap(layer: Any, box: List<Double>, stretch: ShadowStretch? = null): ShadowBitmap? {
		val (l, t, r, b) = layerEdges.map { it.invoke(layer) as Double }
		var w = whole(r - l)
		var h = whole(b - t)
		if (w <= 0 || h <= 0) return null
		var bytes = layerRgba.invoke(layer) as ByteArray
		if (bytes.size != w * h * 4) throw MarklessHostError("a shadow layer of ${bytes.size} bytes is not ${w}x$h RGBA")
		if (stretch != null) {
			bytes = stretch.stretch(bytes, whole(l), whole(t), w, h)
			w += stretch.dx
			h += stretch.dy
		}
		val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
		bitmap.copyPixelsFromBuffer(ByteBuffer.wrap(bytes))
		return Triple(bitmap, whole(l - box[0]), whole(t - box[1]))
	}

	private fun whole(v: Double): Int {
		if (v != Math.floor(v)) throw MarklessHostError("a shadow layer edge $v is not a whole device px")
		return v.toInt()
	}

	companion object {
		/** Null when the app is built without Dragon's engine. */
		val dragon: ShadowRaster? by lazy {
			try {
				ShadowRaster()
			} catch (_: ClassNotFoundException) {
				null
			}
		}
	}
}

/** A shadow's outer and inset layers. */
typealias ShadowLayers = Pair<ShadowBitmap?, ShadowBitmap?>

/** A box's shadow: its paint rastering off the main thread (the last one drawn stays meanwhile), or drawn. */
internal sealed interface ShadowState {
	val paint: ShadowPaint

	data class Rastering(override val paint: ShadowPaint) : ShadowState

	data class Drawn(override val paint: ShadowPaint) : ShadowState
}

/**
 * Each distinct shadow rastered once, off the main thread, and kept while it fits in [maxBytes]. The key is the painter's whole
 * input, positions included: it rasters in Chrome's tiles, so the same box elsewhere on the page is not the same pixels.
 */
internal class ShadowRasters(private val raster: ShadowRaster, private val maxBytes: Long) {
	private val main = Handler(Looper.getMainLooper())
	// One raster at a time at background priority: the painter allocates heavily, and parallel rasters stalled the main thread in GC.
	private val pool = Executors.newSingleThreadExecutor { r ->
		Thread({ android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_BACKGROUND); r.run() }, "markless-shadow").apply { isDaemon = true }
	}
	private val kept = LinkedHashMap<ShadowPaint, ShadowLayers>(16, 0.75f, true)
	private var keptBytes = 0L
	private val waiting = HashMap<ShadowPaint, MutableList<(ShadowLayers) -> Unit>>()

	/** The layers of [paint] if they were rastered and are still kept. Main thread only. */
	fun kept(paint: ShadowPaint): ShadowLayers? = kept[paint]

	/** Rasters [paint] on a background thread and gives its layers to [landed] on the main thread; one raster per paint in flight. */
	fun request(paint: ShadowPaint, landed: (ShadowLayers) -> Unit) {
		waiting[paint]?.let { it.add(landed); return }
		waiting[paint] = mutableListOf(landed)
		pool.execute {
			val result = runCatching { raster.raster(paint) }
			main.post {
				val layers = result.getOrThrow()
				keep(paint, layers)
				waiting.remove(paint)?.forEach { it(layers) }
			}
		}
	}

	private fun keep(paint: ShadowPaint, layers: ShadowLayers) {
		kept.put(paint, layers)?.let { keptBytes -= bytes(it) }
		keptBytes += bytes(layers)
		val eldest = kept.entries.iterator()
		while (keptBytes > maxBytes && eldest.hasNext()) {
			val e = eldest.next()
			if (e.key == paint) continue
			keptBytes -= bytes(e.value)
			eldest.remove()
		}
	}

	private fun bytes(layers: ShadowLayers): Long = (layers.first?.first?.byteCount ?: 0).toLong() + (layers.second?.first?.byteCount ?: 0)

	companion object {
		/** Null when the app is built without Dragon's engine; an eighth of the heap for kept layers. */
		val dragon: ShadowRasters? by lazy { ShadowRaster.dragon?.let { ShadowRasters(it, Runtime.getRuntime().maxMemory() / 8) } }
	}
}
