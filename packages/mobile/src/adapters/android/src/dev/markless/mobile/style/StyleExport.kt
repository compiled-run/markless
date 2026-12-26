package dev.markless.mobile.style

import dev.markless.mobile.core.Json
import dev.markless.mobile.core.MarklessDecodeError
import dev.markless.mobile.core.Js
import dev.markless.mobile.core.JsValue
import dev.markless.mobile.core.arr
import dev.markless.mobile.core.field
import dev.markless.mobile.core.num
import dev.markless.mobile.core.obj
import dev.markless.mobile.core.only
import dev.markless.mobile.core.ScrollRange
import dev.markless.mobile.core.str
import dev.markless.mobile.core.jsonNumber
import dev.markless.mobile.core.jsonString
import dev.markless.mobile.core.text

const val STYLE_EXPORT_SCHEMA_0 = "dragon.native-style-export/0"
const val STYLE_EXPORT_SCHEMA = "dragon.native-style-export/1"
const val APP_STYLE_VERSION = "markless.native-app-style/0"
const val PLAN_VERSION = "dragon.markless-plan/1"

/** The export state that holds the @media band; the host sets it from the device, never from a payload cell. */
const val BAND_KEY = "@env#band"

data class Rgba(val r: Int, val g: Int, val b: Int, val alpha: Int) {
	val argb: Int get() = (alpha shl 24) or (r shl 16) or (g shl 8) or b
}

data class Frame(val x: Double, val y: Double, val width: Double, val height: Double)

data class Edges(val top: Double, val right: Double, val bottom: Double, val left: Double)

sealed interface StyleWrite {
	data class BackgroundColor(val color: Rgba) : StyleWrite
	data object BorderWidths : StyleWrite
	data class BorderStyles(val styles: List<String>) : StyleWrite
	data class BorderColors(val colors: List<Rgba>) : StyleWrite
	/** Eight lengths, x then y radius for top-left, top-right, bottom-right, bottom-left, in CSS px. */
	/** Dragon's eight radius components (percent, value): horizontal then vertical, top-left first; a value is CSS px or a percentage. */
	data class BorderRadius(val radii: List<Pair<Boolean, Double>>) : StyleWrite {
		/**
		 * The corners as Android draws them, an (x, y) pair per corner from top-left, in device px for a border box of [width] by
		 * [height] device px: a percentage of the box's axis, and radii that would overlap shrunk until they fit (css-backgrounds-3 §5.5).
		 */
		fun cornerRadii(width: Double, height: Double, dpr: Double): List<Double> {
			val px = radii.mapIndexed { k, (percent, value) -> if (percent) value / 100 * (if (k < 4) width else height) else value * dpr }
			val fits = listOf(width to px[0] + px[1], width to px[3] + px[2], height to px[4] + px[7], height to px[5] + px[6])
			val f = fits.filter { (_, sum) -> sum > 0 }.minOfOrNull { (side, sum) -> side / sum }?.coerceAtMost(1.0) ?: 1.0
			return (0 until 4).flatMap { c -> listOf(px[c] * f, px[c + 4] * f) }
		}
	}
	/** [size] in CSS px. */
	data class Font(val family: String, val size: Double) : StyleWrite
	data class TextColor(val color: Rgba) : StyleWrite
	/** `overflow-x` / `overflow-y` `auto` or `scroll`: the box hosts its children in a scroll view over its padding box. */
	data class ScrollContainer(val x: Boolean, val y: Boolean) : StyleWrite
	/** `scrollbar-width: none`. */
	data object ScrollIndicatorsHidden : StyleWrite
	/** Children clipped to the padding box (`overflow` other than visible); a scroll container's scroll view is that clip. */
	data object PaddingBoxClip : StyleWrite
	/** `overscroll-behavior: none` on an axis; Android draws no bounce, so it is read and kept only. */
	data class ScrollBounce(val x: Boolean, val y: Boolean) : StyleWrite
	/** clip-path: inset(): top, right, bottom, left, each in CSS px or (percent) of the border box's width or height. */
	data class ClipPathInset(val edges: List<Pair<Double, Boolean>>) : StyleWrite
	/** The text a clip-path leaves exposed to the screen reader; a canvas clip does not change accessibility, so nothing to apply. */
	data object ClipText : StyleWrite
	/** The box paints in another stacking context's order (Dragon's re-hosting); [host] is that context's node. */
	/** [layer] and [z]: only in a factored page's tables, which a combination sorts its layer items by ([composedNodes]). */
	data class PaintOrder(val host: String, val bucket: Int, val rank: Int, val layer: String? = null, val z: Double? = null) : StyleWrite
	/** box-shadow: the computed shadows in list order. */
	data class BoxShadow(val shadows: List<Shadow>) : StyleWrite
	/** A themed checkbox (`appearance: auto`): drawn in [colors] over [StyledNode.checkboxMarks], checked or not as the input's live checkedness says. */
	data class Checkbox(val colors: CheckboxColors) : StyleWrite
	/** `visibility`: visible, hidden or collapse; a box not visible keeps its space and its children, and paints none of its own. */
	data class Visibility(val value: String) : StyleWrite
	/** A select whose appearance devolves to menulist-button: its drop-down arrow is stroked in [color], along [StyledNode.selectArrow]. */
	data class SelectArrow(val color: Rgba) : StyleWrite
	/**
	 * `outline`: [style], [width] and [offset] in CSS px, [color], a 3D style's lighter and darker [tones], the box's corner radius
	 * lengths (percent, value; null: square) and the node whose paint layer paints it, after that layer's flow content.
	 */
	data class Outline(val style: String, val width: Double, val offset: Double, val color: Rgba, val tones: Pair<Rgba, Rgba>?, val radii: List<Pair<Boolean, Double>>?, val layer: String) : StyleWrite
	/** An `<img>` whose src the app sets as it runs: the host draws whatever image loads into its content box, as Chrome does. */
	data class RuntimeImage(val image: LoadedImageSpec) : StyleWrite
	/** `opacity` below 1 that the platform composites: the view's alpha is Chrome's alpha byte / 255, its subtree drawn as one group. */
	data class Opacity(val opacity: Double) : StyleWrite
	/** `transform`: the functions and origin as Dragon wrote them, lengths in CSS px; Dragon's translated paint math resolves them at the box size. */
	data class Transform(val functions: List<TransformFunction>, val originX: TransformLength, val originY: TransformLength) : StyleWrite
	/**
	 * `opacity` below 1 that Dragon pre-composites: the box keeps alpha 1 and shows the group composited over what paints before it.
	 * [backdrop] is the box whose background holds it (null: the canvas), [painters] the earlier groups its backdrop shows, [after]
	 * the sticky box it paints after, [unstable] the earlier paint whose platform capture may differ from the screen.
	 */
	data class OpacityGroup(val opacity: Double, val backdrop: String?, val painters: List<String>, val after: String?, val unstable: List<String> = emptyList()) : StyleWrite
}

/** Dragon's layout unit, which the runtime-image write's content box counts in: 1/64 px, as Blink's LayoutUnit. */
const val DRAGON_LAYOUT_UNITS_PER_PX = 64.0

/**
 * An `<img>` whose src the app sets as it runs: its object-fit, object-position (x then y: a percent, or CSS px), whether
 * image-rendering is pixelated, the no-image outline's colour when its src can be absent (null: it always has one), and its content
 * box at the export's layout, absolute, in Dragon's layout units.
 */
/** [follows]: the box's height follows its image, so the page is laid out again with each decoded image's natural size. */
data class LoadedImageSpec(val fit: String, val position: List<Pair<Boolean, Double>>, val pixelated: Boolean, val outline: Rgba?, val content: Frame?, val follows: Boolean = false)

/** Where a runtime image is painted from, in absolute device px: its content box, and the origin of its node's frame. */
data class RuntimeImagePlace(val content: Frame, val originX: Double, val originY: Double)

/**
 * Dragon's translated paint of an img whose src the app sets as it runs (layout paint.ts runtimeImagePaint), when the app is built
 * with Dragon's engine: from object-fit, object-position, the content box in absolute layout units, the image's size in CSS px and
 * the zoom, the destination rect, the snapped content box and the drawn part (null: none), each in absolute device px.
 */
/** Dragon's translated runtimeImageScrollShift, when the app is built with Dragon's engine: (offset, top, was, now) to the shift. */
object ScrollShift {
	val engine: ((Double, Double, Double, Double) -> Double)? = try {
		val run = Class.forName("dev.dragon.layout.MarklessPaintKt").getMethod("marklessScrollShift", Double::class.javaPrimitiveType, Double::class.javaPrimitiveType, Double::class.javaPrimitiveType, Double::class.javaPrimitiveType)
		({ offset, top, was, now ->
			try {
				run.invoke(null, offset, top, was, now) as Double
			} catch (e: java.lang.reflect.InvocationTargetException) {
				throw e.cause ?: e
			}
		})
	} catch (_: ClassNotFoundException) {
		null
	}
}

object RuntimeImagePaint {
	var engine: ((fit: String, position: List<Pair<Boolean, Double>>, content: Frame, width: Double, height: Double, zoom: Double) -> Triple<Frame, Frame, Frame?>)? = try {
		val run = Class.forName("dev.dragon.layout.MarklessPaintKt").getMethod(
			"marklessRuntimeImagePaint", String::class.java, BooleanArray::class.java, DoubleArray::class.java, DoubleArray::class.java,
			Double::class.javaPrimitiveType, Double::class.javaPrimitiveType, Double::class.javaPrimitiveType,
		)
		({ fit, position, content, width, height, zoom ->
			val r = try {
				run.invoke(null, fit, position.map { it.first }.toBooleanArray(), position.map { it.second }.toDoubleArray(), doubleArrayOf(content.x, content.y, content.width, content.height), width, height, zoom) as DoubleArray
			} catch (e: java.lang.reflect.InvocationTargetException) {
				throw e.cause ?: e
			}
			fun frame(at: Int) = Frame(r[at], r[at + 1], r[at + 2], r[at + 3])
			Triple(frame(0), frame(4), if (r[8].isNaN()) null else frame(8))
		})
	} catch (_: ClassNotFoundException) {
		null
	}

	/** Where an image [width] x [height] CSS px is drawn in [place], at [scale] device px per CSS px. */
	fun paint(image: LoadedImageSpec, place: RuntimeImagePlace, width: Double, height: Double, scale: Double): Triple<Frame, Frame, Frame?> {
		val run = engine ?: throw MarklessDecodeError("an image the app loads is placed by Dragon's paint, which this host does not link")
		val u = DRAGON_LAYOUT_UNITS_PER_PX
		val c = place.content
		return run(image.fit, image.position, Frame(Math.rint(c.x * u), Math.rint(c.y * u), Math.rint(c.width * u), Math.rint(c.height * u)), width, height, scale)
	}
}

/** A transform length: CSS px (`px`), a percentage of the border box (`percent`), or both (`calc`). */
data class TransformLength(val kind: String, val px: Double, val percent: Double)

/** One transform function: [fn] is translate, translateX, translateY, rotate, scale, scaleX or scaleY; [angle] in degrees. */
data class TransformFunction(val fn: String, val x: TransformLength, val y: TransformLength, val angle: Double, val sx: Double, val sy: Double)

/** The plan layout's box kinds that have no border box: the compiler keeps an inline box borderless, and a `<br>` has none. */
internal val BORDERLESS_PLAN_KINDS = setOf("inline", "br")

private val TRANSFORM_FUNCTIONS = listOf("translate", "translateX", "translateY", "rotate", "scale", "scaleX", "scaleY")

/** The outline styles Dragon draws natively: solid and double rings, the others with Blink's side painter. */
val OUTLINE_STYLES = listOf("solid", "double", "dotted", "dashed", "groove", "ridge", "inset", "outset")

/**
 * A select's drop-down arrow as Dragon's plan layout gives it: an open path of [points] (x, y pairs, the first moved to), stroked
 * [strokeWidth] wide with butt caps and miter joins (limit 4), all in device px from the select's snapped border box.
 */
data class SelectArrow(val strokeWidth: Double, val points: List<Double>)

/** A themed checkbox's colours, as Chrome's theme gives them for its accent-color. */
data class CheckboxColors(val uncheckedBackground: Rgba, val uncheckedBorder: Rgba, val checkedBackground: Rgba, val fill: Rgba, val check: Rgba)

/**
 * A themed checkbox's marks as Dragon's plan layout gives them, in device px from the snapped border box: the square ([x], [y],
 * [side]), one fill when [plain]; otherwise its background inset by [backgroundInset] and, unchecked, its border stroked [borderWidth]
 * wide inset by [borderInset], both rounded by [radius]; checked, the square filled and the open path [check] (three x, y pairs)
 * stroked [checkWidth] wide.
 */
data class CheckboxMarks(val x: Double, val y: Double, val side: Double, val plain: Boolean, val radius: Double, val backgroundInset: Double, val borderInset: Double, val borderWidth: Double, val check: List<Double>, val checkWidth: Double)

/** One drawing operation of a dashed or dotted border, in device px; [side] names the side whose colour it takes (-1: none). */
data class BorderOp(val op: String, val side: Int, val alpha: Double, val antialias: Boolean, val points: List<Double>)

/** A dashed or dotted border as Dragon's own native paint draws it, the snapped border box at the origin (relative to the node's frame). */
data class BorderOps(val originX: Double, val originY: Double, val ops: List<BorderOp>)

/** Consecutive glyphs of a text line in one face at one instance size in device px; [xs] are pen origins in device px from the node's frame. */
data class GlyphRun(val face: String, val size: Double, val glyphs: List<Int>, val xs: List<Double>)

/** One line of a text node as Dragon shaped and placed it; [top] and [baseline] in device px from the node's frame. */
data class TextLine(val top: Double, val baseline: Double, val runs: List<GlyphRun>)

/** [scrollRange], device px, only on a scroll container; [lines], only on a framed text node, the glyphs Dragon draws for its [text]. */
data class StyledNode(val id: String, val parent: String?, val kind: String, val frame: Frame?, val borderWidths: Edges?, val writes: List<StyleWrite>, val scrollRange: ScrollRange? = null, val borderOps: BorderOps? = null, val lines: List<TextLine>? = null, val text: String? = null, val selectArrow: SelectArrow? = null, val checkboxMarks: CheckboxMarks? = null, val runtimeImagePlace: RuntimeImagePlace? = null) {
	val drawsSelectArrow: Boolean get() = writes.any { it is StyleWrite.SelectArrow }
	val drawsCheckbox: Boolean get() = writes.any { it is StyleWrite.Checkbox }
	val runtimeImage: LoadedImageSpec? get() = writes.firstNotNullOfOrNull { (it as? StyleWrite.RuntimeImage)?.image }
}

/**
 * Each runtime image's padding at the export's layout, in CSS px (top, right, bottom, left): its content box less its frame and
 * borders. A phone lays the page out at its own size and keeps these, as px padding does not follow the layout.
 */
fun runtimeImagePadding(nodes: List<StyledNode>, dpr: Double): Map<String, List<Double>> =
	placingRuntimeImages(nodes, exported = true).mapNotNull { node ->
		val place = node.runtimeImagePlace ?: return@mapNotNull null
		val frame = node.frame ?: return@mapNotNull null
		val w = node.borderWidths ?: Edges(0.0, 0.0, 0.0, 0.0)
		val left = place.content.x - place.originX - w.left
		val top = place.content.y - place.originY - w.top
		val right = frame.width - w.left - w.right - left - place.content.width
		val bottom = frame.height - w.top - w.bottom - top - place.content.height
		node.id to listOf(top, right, bottom, left).map { it / dpr }
	}.toMap()

/**
 * [nodes] with each framed runtime image placed: at the export's layout ([exported]), its write's content box; at a phone's, its
 * frame less its borders and the export's [padding] for it (device px, top, right, bottom, left).
 */
fun placingRuntimeImages(nodes: List<StyledNode>, exported: Boolean, padding: (String) -> List<Double>? = { null }): List<StyledNode> {
	val absolute = HashMap<String, Pair<Double, Double>>()
	return nodes.map { node ->
		val frame = node.frame ?: return@map node
		val parent = if (node.parent == null) 0.0 to 0.0 else absolute[node.parent] ?: return@map node
		val at = parent.first + frame.x to parent.second + frame.y
		absolute[node.id] = at
		val image = node.runtimeImage ?: return@map node
		val content = if (exported) {
			val lu = image.content ?: throw MarklessDecodeError("\"${node.id}\" draws an image its app loads, but the export gives it no content box")
			val u = DRAGON_LAYOUT_UNITS_PER_PX
			Frame(lu.x / u, lu.y / u, lu.width / u, lu.height / u)
		} else {
			val p = padding(node.id) ?: throw MarklessDecodeError("\"${node.id}\" draws an image its app loads, but the export has no content box for it")
			val w = node.borderWidths ?: Edges(0.0, 0.0, 0.0, 0.0)
			val left = w.left + p[3]
			val top = w.top + p[0]
			Frame(at.first + left, at.second + top, maxOf(0.0, frame.width - left - w.right - p[1]), maxOf(0.0, frame.height - top - w.bottom - p[2]))
		}
		node.copy(runtimeImagePlace = RuntimeImagePlace(content, at.first, at.second))
	}
}

/**
 * One reachable combination of style states: every node's frame and writes, complete, the canvas behind the page (null: white),
 * body's own background in its box when html's background is the canvas (null: body paints none), and [pageScroll] in device px,
 * null when Dragon leaves it undecided.
 */
data class Assignment(val values: Map<String, JsValue>, val nodes: List<StyledNode>, val canvas: Rgba? = null, val body: Rgba? = null, val pageScroll: ScrollRange? = null, val sticky: List<StickyRow> = emptyList(), val textAreas: Map<String, TextAreaLines> = emptyMap()) {
	val byId: Map<String, StyledNode> = nodes.associateBy { it.id }
}

data class StyleState(val key: String, val domain: List<JsValue>)

/** A payload slot Dragon's plan reads, with the value the export is laid out at; [integer] when Dragon sampled whole numbers only. */
data class ExportSlot(val id: String, val initial: Double, val integer: Boolean)

/** One media feature the host evaluates; only `prefers-color-scheme` is implemented. */
/** One comparison of a media feature, as Dragon's `rt-band` reads it. */
data class BandComparison(val op: String, val value: Double, val num: Double, val den: Double)

/** One media feature of the sheet's @media bands, as Dragon wrote it for the device to evaluate. */
data class BandAtom(val feature: String, val keyword: String, val comparisons: List<BandComparison> = emptyList()) {
	/** Whether the atom holds by the colour scheme alone; any other feature needs the page's size. */
	fun holds(dark: Boolean): Boolean {
		if (feature != "prefers-color-scheme" || comparisons.isNotEmpty()) throw MarklessDecodeError("the media feature $feature needs the page's size")
		return when (keyword) {
			"any" -> true
			"dark" -> dark
			"light" -> !dark
			else -> throw MarklessDecodeError("prefers-color-scheme has no keyword \"$keyword\"")
		}
	}
}

/** The sheet's @media bands: per band, the truth value of every atom. */
data class Bands(val atoms: List<BandAtom>, val bands: List<List<Boolean>>) {
	/** The band whose truth vector is the device's, by the colour scheme alone. */
	fun band(dark: Boolean): Int {
		val reading = atoms.map { it.holds(dark) }
		val at = bands.indexOf(reading)
		if (at < 0) throw MarklessDecodeError("no @media band holds the device's reading $reading")
		return at
	}

	/**
	 * The band of a page area [widthPx] x [heightPx] device px at [scale]: Dragon's own lookup (Chrome's media evaluation) when any
	 * atom reads more than the colour scheme, else the colour scheme alone.
	 */
	fun band(dark: Boolean, widthPx: Double, heightPx: Double, scale: Double): Int {
		if (atoms.all { it.feature == "prefers-color-scheme" }) return band(dark)
		val lookup = library ?: throw MarklessDecodeError("@media ${atoms.map { it.feature }} needs Dragon's band lookup, which this host does not link")
		fun bits(v: Double) = "\"${java.lang.Long.toHexString(v.toRawBits()).padStart(16, '0')}\""
		val atomsText = atoms.joinToString(",") { a -> "[${jsonString(a.feature)},${jsonString(a.keyword)},[${a.comparisons.joinToString(",") { "[${jsonString(it.op)},${bits(it.value)},${bits(it.num)},${bits(it.den)}]" }}]]" }
		val bandsText = bands.joinToString(",") { "[${it.joinToString(",")}]" }
		// A phone's readings: a coarse primary pointer that does not hover, and no fine pointer.
		val readings = "[\"coarse\",false,true,false,false,false,$dark]"
		val line = "[\"rt-band\",[[$atomsText],[$bandsText]],[[${bits(Math.rint(widthPx))},${bits(Math.rint(heightPx))},${bits(scale)},$readings]]]"
		val answer = lookup(line)
		val result = Json.parse(answer).arr("band lookup")
		val size = (result.getOrNull(1) as? Json.Arr)?.items?.firstOrNull()?.arr("band lookup size")
		if (result.size != 2 || result[0] != Json.Str("ok") || size?.size != 3) throw MarklessDecodeError("Dragon's band lookup failed at $widthPx x $heightPx px: $answer")
		val hex = (size[2] as? Json.Str)?.value?.takeIf { it.length == 16 } ?: throw MarklessDecodeError("band lookup: ${size[2].text()} is not a number's bit pattern")
		val index = Double.fromBits(java.lang.Long.parseUnsignedLong(hex, 16))
		if (index < 0 || index >= bands.size || index != Math.rint(index)) throw MarklessDecodeError("band lookup: band $index is not a band")
		return index.toInt()
	}

	companion object {
		/** Dragon's translated `runLibraryCase`, when the app is built with Dragon's engine; `rt-band` looks a band up by the page's size. */
		var library: ((String) -> String)? = try {
			val run = Class.forName("dev.dragon.layout.HarnessKt").getMethod("harness_runLibraryCase", String::class.java)
			({ line: String ->
				try {
					run.invoke(null, line) as String
				} catch (e: java.lang.reflect.InvocationTargetException) {
					throw e.cause ?: e
				}
			})
		} catch (_: ClassNotFoundException) {
			null
		}
	}
}

/**
 * One platform's slice of a Dragon style export: per state assignment, frames (device px, relative to the parent box) and
 * lowered writes per node id; [next] is `next[a][s][v]`, the assignment reached by setting state s to its v-th value (-1: none).
 */
/** A system face of a style export (`system:<role>:<weight>`): a file of `/system/fonts` at the fonts.xml instance Dragon measured. */
data class SystemFace(val file: String, val index: Int, val axes: Map<String, Double>)

/** A system sheet's content at one resting height: its own document, laid out in the sheet's content area. */
data class SheetHeight(val snapPoint: Double, val style: StyleExport)

/**
 * One assignment's interaction level: Dragon's interaction runtime tables (JSON text for `rt-interaction`), the node each table
 * index names, each address inside a list row with its list (the state applies to the touched row copy), and each state's entry.
 */
data class InteractionLevel(val tables: String, val addresses: List<String>, val rows: Map<String, String>, val entries: List<Int>)

data class StyleExport(val dpr: Double, val viewportWidth: Double, val viewportHeight: Double, val states: List<StyleState>, val initial: Int, val assignments: List<Assignment>, val next: List<List<List<Int>>>, val bands: Bands? = null, val pageScrollUndecided: String? = null, val sheets: Map<String, List<SheetHeight>> = emptyMap(), val systemFaces: Map<String, SystemFace> = emptyMap(),
	/** Dragon's layout plan ([PLAN_VERSION]): with it the page lays out at the screen's own size. */
	val plan: LayoutPlan? = null,
	/** Every face the page names, by id, as the build lists it: the host opens them for shaping when the page opens. */
	val pageFaces: List<String> = emptyList(),
	/** Dragon's animator tables for the page's transitions and animations (JSON text), which the host runs with the plan. */
	val anim: String? = null,
	/** A factored page with [anim]: the whole plan and the product's combinations (JSON text), each assignment of the tables. */
	val animGroups: Pair<String, String>? = null,
	/** Per assignment: each Dragon id the plan's geometry names, with the export's id for it (empty: no ids differ). */
	val planNames: List<Map<String, String>> = emptyList(),
	/** The payload slots the plan reads, in the order [laidOut] takes their values. */
	val slots: List<ExportSlot> = emptyList(),
	/** Each list whose rows the phone lays out: the box its rows hang from and the Dragon ids of one row's top boxes, in order. */
	val planRepeats: List<PlanRepeat> = emptyList(),
	/** Per assignment, its interaction states (`:hover`, `:active`, `:focus`), whose entries follow the assignments. */
	val interaction: List<InteractionLevel> = emptyList(),
	/** Per assignment: the export ids of the inline boxes in the plan's layout tree, whose texts and boxes the export parents to their block container. */
	val inlineBoxes: List<Set<String>> = emptyList(),
	/** Only for a factored page: an entry's state values, read without composing its nodes. */
	val groupedValues: ((Int) -> Map<String, JsValue>)? = null,
	/** Only for a factored page: the combination an entry belongs to, by arithmetic. */
	val groupedAssignment: ((Int) -> Int)? = null,
	/** After [laidOut]: Dragon's answers by layout key, which a later layout at the same inputs reuses. */
	val laidAnswers: Map<String, String> = emptyMap(),
	/** After [laidOut]: the entries Dragon did not lay out that lay out as an entry it did, each made from that answer when read. */
	val laidAlike: Set<Int> = emptySet(),
) {

	/** An entry's state values; a factored page's come from its combination, so its nodes are not composed for them. */
	fun values(entry: Int): Map<String, JsValue> = groupedValues?.invoke(entry) ?: assignments[entry].values

	/** The assignment an entry belongs to: itself, or for an interaction state the assignment whose level holds it. */
	fun assignmentOf(entry: Int): Int = groupedAssignment?.invoke(entry) ?: interaction.indexOfFirst { entry in it.entries }.takeIf { it >= 0 } ?: entry

	/** [entry] and each assignment that differs from it only in its @media band; an interaction state is laid out only when shown. */
	// Read from the state program: the assignments setting only the band reaches, not every assignment's values (a factored page
	// has thousands, and this runs on every layout pass).
	// With [bands], only the twins in those bands: the ones a page area can select (a band's index is its column: see init).
	fun bandTwins(entry: Int, bands: Set<Int>? = null): Set<Int> {
		if (entry !in assignments.indices) return setOf(entry)
		val assignment = if (entry < next.size) entry else assignmentOf(entry)
		val twins = hashSetOf(entry, assignment)
		if (bandState < 0 || assignment !in next.indices) return twins
		for ((band, k) in next[assignment][bandState].withIndex()) if (k >= 0 && (bands == null || band in bands)) twins.add(k)
		return twins
	}

	/** The bands a page area [width] x [height] CSS px at [scale] selects in either colour scheme, as [band] reads them once laid out there; null without @media. */
	fun bandsAt(width: Double, height: Double, scale: Double): Set<Int>? = bands?.let { b -> setOf(false, true).map { b.band(it, width * scale, height * scale, scale) }.toSet() }


	/** The index of [BAND_KEY] among [states], or -1 for an export without @media. */
	val bandState: Int = states.indexOfFirst { it.key == BAND_KEY }

	init {
		if ((bandState >= 0) != (bands != null)) throw MarklessDecodeError("style export has ${if (bands == null) "no band table" else "a band table"} but ${if (bandState >= 0) "a" else "no"} $BAND_KEY state")
		if (bands != null && states[bandState].domain != bands.bands.indices.map { JsValue.Num(it.toDouble()) }) throw MarklessDecodeError("$BAND_KEY's domain does not name every band")
	}

	/** The band for the device's appearance and the page area this export is laid out at; 0 without @media. */
	fun band(dark: Boolean): Int = bands?.band(dark, viewportWidth * dpr, viewportHeight * dpr, dpr) ?: 0

	/**
	 * The assignment matching the cells' values at mount and the device's band, [initial] when it matches. Every state but the
	 * band must follow exactly one of [cells] (the payload's styled cells); with [everyCell], every styled cell must have a state
	 * (a page's export), else only the cells its nodes read do (a sheet's).
	 */
	fun start(cells: List<String>, value: (String) -> JsValue, dark: Boolean, everyCell: Boolean = true, branches: List<String> = emptyList(), arm: (String) -> JsValue? = { null }, rowStates: Set<String> = emptySet()): Int {
		// A branch's state is the arm it shows; one no arm around it shows keeps a value no box reads: its first.
		val wanted = states.mapIndexed { s, st ->
			when {
				s == bandState -> JsValue.Num(band(dark).toDouble())
				// A state of each row styles only the rows, which take their own; the page keeps the template's.
				st.key in rowStates -> values(initial)[st.key] ?: st.domain[0]
				else -> cellOf(st, cells + branches).let { c -> if (c in branches) arm(c) ?: st.domain[0] else value(c) }
			}
		}
		if (everyCell) for (c in cells) stateFor(c)
		fun matches(a: Int): Boolean {
			val values = values(a)
			return states.withIndex().all { (s, st) -> values[st.key]?.let { Js.strictEquals(it, wanted[s]) } == true }
		}
		if (matches(initial)) return initial
		// A product the build wrote as arithmetic numbers its combinations by their states' values: read, not searched.
		val digits = states.mapIndexed { s, st -> st.domain.indexOfFirst { Js.strictEquals(it, wanted[s]) } }
		if (digits.none { it < 0 }) (next as? NumberedCombinations)?.combination(digits)?.let { if (matches(it)) return it }
		// Interaction states come after the assignments and share their values; a page starts in an assignment.
		return next.indices.firstOrNull(::matches) ?: throw MarklessDecodeError("no style assignment matches the values ${states.map { it.key }.zip(wanted)}")
	}

	private fun cellOf(state: StyleState, cells: List<String>): String {
		val named = cells.filter { state.key == it || state.key.endsWith("#$it") }
		if (named.size != 1) throw MarklessDecodeError("style state \"${state.key}\" follows ${named.size} styled cells or branches of the payload")
		return named[0]
	}

	/** The export state for a payload cell, or -1 when no state follows it. */
	fun stateOrNone(cell: String): Int = if (states.none { it.key == cell || it.key.endsWith("#$cell") }) -1 else stateFor(cell)

	/** The layouts of a system sheet's content, one per resting height in [snapPoints] order; a sheet without them is refused. */
	fun sheetHeights(sheet: String, snapPoints: List<Double>): List<StyleExport> {
		val heights = sheets[sheet] ?: throw MarklessDecodeError("the page is styled but its style export has no styles for the content of system sheet \"$sheet\"")
		if (heights.map { it.snapPoint } != snapPoints) throw MarklessDecodeError("system sheet \"$sheet\" rests at $snapPoints but its styles are laid out at ${heights.map { it.snapPoint }}")
		return heights.map { it.style }
	}

	/** The export state for a payload cell: its key is the cell id, or ends in `#<cell id>`. */
	fun stateFor(cell: String): Int {
		val matches = states.withIndex().filter { (_, st) -> st.key == cell || st.key.endsWith("#$cell") }
		if (matches.size != 1) throw MarklessDecodeError("style export has ${matches.size} states for cell \"$cell\" (keys ${states.map { it.key }})")
		return matches[0].index
	}

	/** The assignment reached from [current] when state [state] takes [value]; an unreachable or unknown value is an error. */
	fun next(current: Int, state: Int, value: JsValue): Int {
		val v = states[state].domain.indexOfFirst { Js.strictEquals(it, value) }
		if (v < 0) throw MarklessDecodeError("style state \"${states[state].key}\" has no value $value in its domain")
		val to = next[current][state][v]
		if (to < 0) throw MarklessDecodeError("style state \"${states[state].key}\" = $value is unreachable from assignment $current")
		return to
	}

	/** The imgs of assignment [k] whose height follows their image: the only natural sizes its layout reads. */
	fun imageFollowers(k: Int): List<String> =
		assignments[k].nodes.filter { it.runtimeImage?.follows == true && it.frame != null }.map { it.id }.sorted()

	/** Each img of assignment [k] whose height follows its image, by Dragon id: its natural size in CSS px, or null while it has none. */
	private fun naturalsText(k: Int, dragonId: Map<String, String>, naturals: Map<String, List<Double>>): String {
		val followers = imageFollowers(k)
		if (followers.isEmpty()) return ""
		return ",\"naturals\":" + Json.Obj(LinkedHashMap(followers.associate { id -> (dragonId[id] ?: id) to (naturals[id]?.let { n -> Json.Arr(n.map { Json.Num(it) }) } ?: Json.Null) })).text()
	}

	/**
	 * This export laid out again by Dragon's plan for a page [width] x [height] dp at [scale]: every assignment's frames, border
	 * widths, text lines, dashed borders and scroll ranges, in this screen's device px. [layout] is Dragon's translated
	 * `runMarklessLayoutWithPlan`, given the plan sent once ([LayoutPlan.whole]) and a line without it; [slotValues] are the
	 * current values of [slots], in their order, and the writes they move are written in. Without a plan the export is returned
	 * as it is. An entry whose layout input is the same as one already laid out at these inputs (`planSameLayout`) takes that
	 * entry's answer without calling Dragon; so does each interaction state a touch can show next, made when first read ([laidAlike]).
	 */
	fun laidOut(width: Double, height: Double, scale: Double, layout: (LayoutPlan, String) -> String, slotValues: List<Double> = emptyList(), rows: ((Int) -> Map<String, List<LaidOutRow>>)? = null, rowsLayout: ((LayoutPlan, String) -> String)? = null, texts: Map<String, String> = emptyMap(), entries: Set<Int>? = null, previous: StyleExport? = null, naturals: Map<String, List<Double>> = emptyMap()): StyleExport {
		val plan = plan ?: return this
		if (slotValues.size != slots.size) throw MarklessDecodeError("the style export reads ${slots.size} slots; the layout was given ${slotValues.size} values")
		val hex = { list: List<Double> -> Json.Arr(list.map { Json.Str(java.lang.Long.toHexString(it.toRawBits()).padStart(16, '0')) }) }
		val slotsText = if (slots.isEmpty()) "" else ",\"slots\":${hex(slotValues).text()}"
		var undecided: String? = null
		val answers = HashMap(previous?.laidAnswers.orEmpty())
		/** Entry [k]'s layout [line], and its [key]: the line with the plan entries it sends named by their layout classes. */
		class Prepared(val line: String, val key: String, val live: Boolean, val names: Map<String, String>, val shown: Map<String, List<LaidOutRow>>?, val rowEntry: (Int) -> Int, val relaidTexts: Map<String, String>, val lists: String?)
		fun prepared(k: Int, sending: Boolean = true): Prepared {
			val names = planNames.getOrNull(k) ?: emptyMap()
			val dragonId = names.entries.associate { (d, m) -> m to d }
			// An interaction state's rows are its assignment's; laid out in the state, a row of that assignment takes the state's look
			// (the host shows it on the touched copy only).
			val shown = if (planRepeats.isEmpty()) null else rows?.invoke(assignmentOf(k))
			val rowEntry = { a: Int -> if (a == assignmentOf(k)) k else a }
			// The page's own texts whose current string is not the one this assignment was laid out with, by Dragon id; a text an arm hides there has no box to lay out.
			val changed = texts.entries.filter { (id, text) -> assignments[k].byId[id]?.takeIf { it.frame != null }?.text?.let { it != text } ?: false }.sortedBy { it.key }
			// The page's texts as this layout lays them out: the changed ones with their current string, which its lines draw.
			val relaidTexts = changed.associate { it.key to it.value }
			if (!sending) return Prepared("", "", shown != null || changed.isNotEmpty(), names, shown, rowEntry, relaidTexts, if (shown != null) "" else null)
			// The plan entries this layout reads, [k] first: the line names them, by their index in the plan Dragon keeps.
			val sent = linkedMapOf(k to 0)
			// A factored page sends each table's entry, then the plan entries its rows are laid out from beyond those.
			val rowParts = ArrayList<Int>()
			val rowIndex = { a: Int, r: PlanRepeat -> if (plan.grouped) plan.rowEntry(k, assignmentOf(k), rowEntry(a), r.template, rowParts) else sent.getOrPut(rowEntry(a)) { sent.size } }
			val lists = shown?.let { byList ->
				Json.Arr(planRepeats.flatMap { r ->
					// A list an arm hides at this assignment has no box to hold rows: its rows are not laid out there.
					val parentShown = r.parent == "body" || assignments[k].byId[names[r.parent] ?: r.parent]?.frame != null
					// An inner list goes once per row of its outer list, every such row included, even one that shows none of its rows.
					planRepeats.copies(r, byList).map { copy ->
						obj("parent" to Json.Str(copy.parent), "template" to Json.Arr(r.template.map { Json.Str(it) }), "rows" to Json.Arr((if (parentShown) byList[copy.rows] ?: emptyList() else emptyList()).map { row ->
							val fields = mutableListOf<Pair<String, Json>>("key" to Json.Str(row.key), "assignment" to Json.Num(rowIndex(row.assignment, r).toDouble()), "texts" to Json.Arr(row.texts.entries.sortedBy { it.key }.map { (id, text) -> Json.Arr(listOf(Json.Str(dragonId[id] ?: id), Json.Str(text))) }))
							if (slots.isNotEmpty()) fields.add("slots" to hex(slots.mapIndexed { i, s -> row.slots[s.id] ?: slotValues[i] }))
							obj(*fields.toTypedArray())
						}))
					}
				}).text()
			}
			val live = lists != null || changed.isNotEmpty()
			val textsText = if (changed.isEmpty()) "" else (if (lists == null) ",\"rows\":[]" else "") + ",\"texts\":" + Json.Arr(changed.map { (id, text) -> Json.Arr(listOf(Json.Str(dragonId[id] ?: id), Json.Str(text))) }).text()
			val head = "{\"assignment\":0,\"dpr\":${jsonNumber(scale)},\"viewport\":{\"width\":${jsonNumber(width)},\"height\":${jsonNumber(height)}},\"safeArea\":{\"top\":0,\"right\":0,\"bottom\":0,\"left\":0}"
			val tail = "${plan.groupsLine}$slotsText${if (lists != null) ",\"rows\":$lists" else ""}$textsText${naturalsText(k, dragonId, naturals)},\"sticky\":true,\"textAreas\":true}"
			// Dragon keeps the plan it was sent once ([LayoutPlan.whole]); the line names the plan entries this layout reads, in order.
			val entriesText = plan.entries(sent.keys, rowParts)?.let { ",\"entries\":[${it.joinToString(",")}]" } ?: ""
			// A row names its plan entry by its place among those sent, so the entries' classes in that order key the whole line.
			val classesText = ",\"classes\":[${plan.classes(sent.keys, rowParts).joinToString(",")}]"
			return Prepared(head + entriesText + tail, head + classesText + tail, live, names, shown, rowEntry, relaidTexts, lists)
		}
		/** Each entry's key as [lay] built it. */
		val keys = HashMap<Int, String>()
		// A state that lays out as its assignment ([laidAlike]) takes that answer as given: building its line would only rebuild the key.
		fun lay(k: Int, answered: String? = null): Assignment {
			val p = prepared(k, sending = answered == null)
			if (answered == null) keys[k] = p.key
			val names = p.names
			val shown = p.shown
			val rowEntry = p.rowEntry
			val relaidTexts = p.relaidTexts
			val lists = p.lists
			val live = p.live
			if (live && rowsLayout == null) throw MarklessDecodeError("a page whose rows or texts follow state needs Dragon's live layout")
			val known = answered ?: answers[p.key]
			val answer = known ?: if (live) rowsLayout!!(plan, p.line) else layout(plan, p.line)
			val result = Json.parse(answer)
			val parts = result.arr("plan layout")
			val slotted = slots.isNotEmpty()
			// Dragon's live layout answers a slotted page with each row's write numbers, an empty list when it lays out texts and no rows.
			val fixed = if (!slotted) 3 else if (live) 5 else 4
			if (parts.size < fixed || parts.size > fixed + 4 || parts[0] != Json.Str("ok")) throw MarklessDecodeError("Dragon's layout at $width x $height dp and ${scale}x failed: ${result.text()}")
			if (known == null) answers[p.key] = answer
			// A row's copy is named "<Dragon id>@<key>": the export names it by the template's export id and the key.
			fun exportId(id: String): String {
				val at = id.indexOf('@')
				return if (at < 0) names[id] ?: id else (names[id.substring(0, at)] ?: id.substring(0, at)) + id.substring(at)
			}
			val arrows = HashMap<String, SelectArrow>()
			val marks = HashMap<String, CheckboxMarks>()
			val sticky = ArrayList<StickyRow>()
			val areas = HashMap<String, TextAreaLines>()
			val tags = HashSet<String>()
			for (tagged in parts.drop(fixed)) {
				val suffix = tagged.arr("plan layout suffix")
				if (suffix.size != 2) throw MarklessDecodeError("plan layout: expected [tag, entries], found ${tagged.text()}")
				val tag = suffix[0].str("plan layout suffix tag")
				if (!tags.add(tag)) throw MarklessDecodeError("plan layout: $tag is given twice")
				if (tag == "sticky") {
					for (e in suffix[1].arr("plan layout sticky")) {
						val f = e.arr("plan layout sticky box")
						if (f.size != 15) throw MarklessDecodeError("plan layout sticky box: expected an id and 14 numbers")
						sticky.add(StickyRow(exportId(f[0].str("plan layout sticky id")), e))
					}
					continue
				}
				if (tag == "text-areas") {
					for (e in suffix[1].arr("plan layout text areas")) {
						val t = e.arr("plan layout text area")
						if (t.size != 4) throw MarklessDecodeError("plan layout text area: expected id, pitch, above and insets")
						val insets = t[3].arr("plan layout text area insets").map { planNumber(it) }
						if (insets.size != 4) throw MarklessDecodeError("plan layout text area insets: expected top, right, bottom and left")
						areas[exportId(t[0].str("plan layout text area id"))] = TextAreaLines(planNumber(t[1]), planNumber(t[2]), insets)
					}
					continue
				}
				if (tag == "checkbox-marks") {
					for (e in suffix[1].arr("plan layout checkbox marks")) {
						val m = e.arr("plan layout checkbox marks")
						if (m.size != 11) throw MarklessDecodeError("plan layout checkbox marks: expected id, square, plain, radius, insets, border width, check and check width")
						val id = exportId(m[0].str("plan layout checkbox marks id"))
						if (id in marks) throw MarklessDecodeError("plan layout: $id has two checkbox marks")
						val check = m[9].arr("plan layout checkbox check of $id").map { planNumber(it) }
						if (check.size != 6) throw MarklessDecodeError("plan layout checkbox check of $id: a check is three points")
						val plain = (m[4] as? Json.Bool ?: throw MarklessDecodeError("plan layout checkbox marks of $id: plain must be a boolean")).value
						marks[id] = CheckboxMarks(planNumber(m[1]), planNumber(m[2]), planNumber(m[3]), plain, planNumber(m[5]), planNumber(m[6]), planNumber(m[7]), planNumber(m[8]), check, planNumber(m[10]))
					}
					continue
				}
				if (tag != "menulist-arrows") throw MarklessDecodeError("plan layout: unknown tag $tag")
				for (a in suffix[1].arr("plan layout arrows")) {
					val f = a.arr("plan layout arrow")
					if (f.size != 3) throw MarklessDecodeError("plan layout arrow: expected id, stroke width and path")
					val id = exportId(f[0].str("plan layout arrow id"))
					if (id in arrows) throw MarklessDecodeError("plan layout: $id has two arrows")
					val points = f[2].arr("plan layout arrow of $id").flatMapIndexed { k, g ->
						val segment = g.arr("plan layout arrow of $id")
						if (segment.size != 3 || segment[0] != Json.Str(if (k == 0) "move" else "line")) throw MarklessDecodeError("plan layout arrow of $id: its path is a move and then lines")
						listOf(planNumber(segment[1]), planNumber(segment[2]))
					}
					if (points.size < 4) throw MarklessDecodeError("plan layout arrow of $id: its path needs a move and a line")
					arrows[id] = SelectArrow(planNumber(f[1]), points)
				}
			}
			val page = parts[1].arr("plan layout page scroll")
			// Dragon's ["undecided", node, reason] when it could not decide the page's range at this size.
			if (page.size == 3) undecided = "${page[1].str("plan layout page scroll node")}: ${page[2].str("plan layout page scroll reason")}"
			val pageScroll = if (page.size == 3) null else range(rangeJson(page, "plan layout page scroll"), "plan layout page scroll")
			val geometry = HashMap<String, List<Json>>()
			for (g in parts[2].arr("plan layout nodes")) {
				val f = g.arr("plan layout node")
				geometry[exportId(f.firstOrNull()?.str("plan layout node id") ?: throw MarklessDecodeError("plan layout node has no id"))] = f
			}
			val assignment = assignments[k]
			val moved = HashMap<String, MutableList<List<Json>>>()
			if (slots.isNotEmpty()) for (w in parts[3].arr("plan layout writes")) {
				val f = w.arr("plan layout write")
				if (f.size != 4) throw MarklessDecodeError("plan layout write ${w.text()}: expected node, write kind, path and value")
				val id = f[0].str("plan layout write node")
				if (assignment.byId[id] == null) throw MarklessDecodeError("Dragon's layout moves a write of $id, which assignment $k has no node for")
				moved.getOrPut(id) { ArrayList() }.add(f)
			}
			// Each row's own write numbers, by row key and the template node they write: the row's copy takes them.
			val rowMoved = HashMap<String, HashMap<String, MutableList<List<Json>>>>()
			if (slots.isNotEmpty() && lists != null) for (e in parts[4].arr("plan layout row writes")) {
				val entry = e.arr("plan layout row writes[]")
				if (entry.size != 2) throw MarklessDecodeError("plan layout row writes ${e.text()}: expected a row key and its writes")
				val own = HashMap<String, MutableList<List<Json>>>()
				for (w in entry[1].arr("plan layout row writes[].writes")) {
					val f = w.arr("plan layout write")
					if (f.size != 4) throw MarklessDecodeError("plan layout write ${w.text()}: expected node, write kind, path and value")
					own.getOrPut(f[0].str("plan layout write node")) { ArrayList() }.add(f)
				}
				rowMoved[entry[0].str("plan layout row key")] = own
			}
			// The template of each list: one row's nodes, which no view shows; each row is a copy of them laid out here.
			val template = HashMap<String, Pair<PlanRepeat, Boolean>>()
			if (shown != null) for (r in planRepeats) {
				val tops = r.template.map { names[it] ?: it }.toSet()
				for (node in assignment.nodes) {
					var at: String? = node.id
					while (at != null && at !in tops) at = assignment.byId[at]?.parent
					if (at != null) template[node.id] = r to (node.id in tops)
				}
			}
			val withRows = ArrayList<StyledNode>()
			for (node in assignment.nodes) {
				val place = template[node.id]
				if (place == null || shown == null) {
					withRows.add(node)
					continue
				}
				withRows.add(node.copy(frame = null, borderWidths = null, borderOps = null, scrollRange = null, lines = null))
				for (list in planRepeats.copies(place.first, shown)) for (row in shown[list.rows] ?: emptyList()) {
					val own = assignments[rowEntry(row.assignment)].byId[node.id] ?: throw MarklessDecodeError("assignment ${row.assignment} has no node ${node.id} for row ${row.key}")
					val key = "${list.prefix}${row.key}"
					// A top box of an inner list's row hangs from its list's parent box as copied in the outer row.
					val top = if (list.prefix.isEmpty()) node.parent else node.parent?.let { "$it@${list.prefix.dropLast(1)}" }
					val copy = own.copy(id = "${node.id}@$key", parent = if (place.second) top else node.parent?.let { "$it@$key" }, text = if (own.kind == "text") (row.texts[node.id] ?: own.text) else own.text)
					// A row's text its item empties has no box, as on the web.
					if (copy.kind == "text" && copy.text == "") {
						withRows.add(copy.copy(frame = null, borderWidths = null, borderOps = null, scrollRange = null, lines = null))
						continue
					}
					withRows.add(rowMoved[key]?.get(node.id)?.let { copy.copy(writes = slotWrites(copy, it)) } ?: copy)
				}
			}
			val padding = runtimeImagePadding(assignment.nodes, dpr)
			return assignment.copy(pageScroll = pageScroll, sticky = sticky, textAreas = areas, nodes = placingRuntimeImages(withRows.map { slotted ->
				val node = moved[slotted.id]?.let { slotted.copy(writes = slotWrites(slotted, it)) } ?: slotted
				if (node.frame == null) return@map node
				// A text whose state emptied it has no box, as on the web.
				val f = geometry[node.id] ?: if (node.kind == "text" && relaidTexts[node.id] == "") return@map node.copy(frame = null, borderWidths = null, borderOps = null, scrollRange = null, lines = null) else throw MarklessDecodeError("Dragon's layout has no box for ${node.id}")
				val what = "plan layout of ${node.id}"
				if (f.size != 6) throw MarklessDecodeError("$what: expected id, frame, border widths, lines, border operations and scroll range")
				val frame = f[1].arr(what).map { planNumber(it) }
				if (frame.size != 4) throw MarklessDecodeError("$what: expected x, y, width and height")
				val widths = if (f[2] == Json.Null) null else f[2].arr(what).map { planNumber(it) }.also { if (it.size != 4) throw MarklessDecodeError("$what: border widths are not four sides") }
				val lines = if (f[3] == Json.Null) null else textLines(Json.Arr(f[3].arr(what).map { l ->
					val line = l.arr("$what.lines[]")
					obj("top" to planNumbers(line[0]), "baseline" to planNumbers(line[1]), "runs" to Json.Arr(line[2].arr("$what.runs").map { r ->
						val run = r.arr("$what.runs[]")
						obj("face" to run[0], "size" to planNumbers(run[1]), "glyphs" to planNumbers(run[2]), "xs" to planNumbers(run[3]))
					}))
				}), "$what.lines")
				val ops = if (f[4] == Json.Null) null else borderOps(planBorderOps(f[4], what), "$what.borderOps")
				val scroll = if (f[5] == Json.Null) null else range(rangeJson(f[5].arr(what), what), what)
				val arrow = arrows.remove(node.id)
				if (arrow != null && !node.drawsSelectArrow) throw MarklessDecodeError("Dragon's layout gives ${node.id} an arrow, but it draws none")
				if (arrow == null && node.drawsSelectArrow) throw MarklessDecodeError("\"${node.id}\" draws a drop-down arrow, but Dragon's layout gives it no arrow geometry")
				val mark = marks.remove(node.id)
				if (mark != null && !node.drawsCheckbox) throw MarklessDecodeError("Dragon's layout gives ${node.id} checkbox marks, but it draws no checkbox")
				if (mark == null && node.drawsCheckbox) throw MarklessDecodeError("\"${node.id}\" draws a themed checkbox, but Dragon's layout gives it no marks")
				node.copy(
					frame = Frame(frame[0], frame[1], frame[2], frame[3]), borderWidths = widths?.let { Edges(it[0], it[1], it[2], it[3]) },
					borderOps = ops, scrollRange = scroll, lines = if (node.kind == "text") lines else null, selectArrow = arrow, checkboxMarks = mark,
					text = if (node.kind == "text") (relaidTexts[node.id] ?: node.text) else node.text,
				)
			}, exported = false) { id -> padding[id.substringBefore('@')]?.map { it * scale } }).also {
				if (arrows.isNotEmpty()) throw MarklessDecodeError("Dragon's layout gives an arrow for ${arrows.keys.sorted().first()}, which it shows no box for")
				if (marks.isNotEmpty()) throw MarklessDecodeError("Dragon's layout gives checkbox marks for ${marks.keys.sorted().first()}, which it shows no box for")
			}
		}
		// An entry the page does not show yet keeps the boxes it had; the host lays it out when a state first shows it. A factored
		// page's entries are made only when read.
		if (plan.grouped && entries == null) throw MarklessDecodeError("a factored page lays out only the entries it shows")
		val done = (entries?.sorted() ?: assignments.indices.toList()).associateWith { lay(it) }
		// The entries a touch can show next: each laid assignment's interaction states. One whose key was answered is made from that
		// answer when first read, so the touch lays nothing out. (A state change's assignment is laid out when it is reached, from
		// the answer its key has if any: the assignments one change reaches are too many to key at every layout.)
		// A state has its assignment's key when it has the same layout class (so the same tree, texts and boxes) and each of its
		// rows is laid out from a plan entry of the same class at the same place in the line; read without building the line.
		/** An assignment's shown rows, each with the plan entry it is laid out from, and the assignment's classes with them. */
		class RowsLaid(val rows: List<LaidOutRow>, val at: List<LayoutPlan.RowAt>, val entries: List<Int>, val classes: List<Int>)
		// Read once per assignment for all its states (about 200 on a factored page), not once per state; null when unreadable.
		val rowsLaid = HashMap<Int, RowsLaid?>()
		fun rowsLaidOf(a: Int, rows: (Int) -> Map<String, List<LaidOutRow>>): RowsLaid? {
			if (rowsLaid.containsKey(a)) return rowsLaid[a]
			val made = run {
				val shown = runCatching { rows(a) }.getOrNull() ?: return@run null
				val names = planNames.getOrNull(a) ?: emptyMap()
				val sent = plan.partsOf(a)
				val listed = ArrayList<LaidOutRow>()
				val ats = ArrayList<LayoutPlan.RowAt>()
				val entries = ArrayList<Int>()
				val aRows = ArrayList<Int>()
				for (r in planRepeats) {
					if (r.parent != "body" && assignments[a].byId[names[r.parent] ?: r.parent]?.frame == null) continue
					for (row in planRepeats.copies(r, shown).flatMap { shown[it.rows] ?: emptyList() }) {
						val at = runCatching { plan.rowAt(a, row.assignment, r.template) }.getOrNull() ?: return@run null
						entries.add(plan.rowEntry(a, row.assignment, at, sent, aRows))
						listed.add(row)
						ats.add(at)
					}
				}
				RowsLaid(listed, ats, entries, plan.classes(listOf(a), aRows))
			}
			rowsLaid[a] = made
			return made
		}
		fun keyedAs(c: Int, a: Int): Boolean {
			if (plan.classes(listOf(c)) != plan.classes(listOf(a))) return false
			// An ungrouped page sends the entry first, then each row's in the order the rows name them: a row of `a` names `c`'s.
			if (!plan.grouped || planRepeats.isEmpty() || rows == null) return true
			val laid = rowsLaidOf(a, rows) ?: return false
			val sent = plan.partsOf(c)
			val cRows = ArrayList<Int>()
			for ((i, row) in laid.rows.withIndex()) {
				if (plan.rowEntry(c, if (row.assignment == a) c else row.assignment, laid.at[i], sent, cRows) != laid.entries[i]) return false
			}
			return plan.classes(listOf(c), cRows) == laid.classes
		}
		val earlier = previous?.laidAlike.orEmpty()
		val alike = HashMap<Int, String>()
		for (a in done.keys.sorted()) if (a < next.size) {
			val answer = keys[a]?.let { answers[it] } ?: continue
			interaction.getOrNull(a)?.entries?.forEach { c -> if (c !in done && c !in earlier && keyedAs(c, a)) alike[c] = answer }
		}
		val before = (previous ?: this).assignments
		val laid: List<Assignment> = LazyList(assignments.size) { k -> done[k] ?: alike[k]?.let { lay(k, it) } ?: before[k] }
		return copy(dpr = scale, viewportWidth = width, viewportHeight = height, assignments = laid, pageScrollUndecided = undecided ?: pageScrollUndecided, laidAnswers = answers, laidAlike = earlier + alike.keys)
	}

	companion object {
		const val ANDROID_BACKEND = "android-views"

		/** A number of Dragon's plan layout: its IEEE 754 bit pattern as 16 hex digits. */
		internal fun planNumber(v: Json): Double {
			val hex = (v as? Json.Str)?.value?.takeIf { it.length == 16 } ?: throw MarklessDecodeError("plan layout: ${v.text()} is not a number's bit pattern")
			return Double.fromBits(java.lang.Long.parseUnsignedLong(hex, 16))
		}

		/** [node]'s writes with the numbers Dragon's layout moved, each `[node, kind, path, value]` naming one write by kind. */
		private fun slotWrites(node: StyledNode, moves: List<List<Json>>): List<StyleWrite> {
			val writes = node.writes.toMutableList()
			for (m in moves) {
				val kind = m[1].str("plan layout write kind")
				val path = m[2].arr("plan layout write path")
				val value = planNumber(m[3])
				val refused = { MarklessDecodeError("Dragon's layout moves ${Json.Arr(path).text()} of ${node.id}'s $kind write, which this host cannot write") }
				val at = writes.indices.filter { kindOf(writes[it]) == kind }.singleOrNull() ?: throw refused()
				if (value != Math.rint(value) || value < 0 || value > 255) throw MarklessDecodeError("Dragon's layout gives ${node.id}'s $kind ${Json.Arr(path).text()} $value, not a byte")
				val byte = value.toInt()
				fun channel(c: Rgba, ch: Json): Rgba = when ((ch as? Json.Str)?.value) {
					"r" -> c.copy(r = byte)
					"g" -> c.copy(g = byte)
					"b" -> c.copy(b = byte)
					"alpha" -> c.copy(alpha = byte)
					else -> throw refused()
				}
				writes[at] = when (val w = writes[at]) {
					is StyleWrite.BackgroundColor -> if (path.size == 2 && path[0] == Json.Str("color")) StyleWrite.BackgroundColor(channel(w.color, path[1])) else throw refused()
					is StyleWrite.TextColor -> if (path.size == 2 && path[0] == Json.Str("color")) StyleWrite.TextColor(channel(w.color, path[1])) else throw refused()
					is StyleWrite.BorderColors -> {
						val i = (path.getOrNull(1) as? Json.Num)?.value
						if (path.size != 3 || path[0] != Json.Str("colors") || i == null || i != Math.rint(i) || i < 0 || i >= w.colors.size) throw refused()
						StyleWrite.BorderColors(w.colors.toMutableList().also { it[i.toInt()] = channel(it[i.toInt()], path[2]) })
					}
					else -> throw refused()
				}
			}
			return writes
		}

		/** The export's `kind` of the writes a slot can move. */
		private fun kindOf(w: StyleWrite): String? = when (w) {
			is StyleWrite.BackgroundColor -> "background-color"
			is StyleWrite.TextColor -> "text-color"
			is StyleWrite.BorderColors -> "border-colors"
			else -> null
		}

		/** Bit patterns as numbers, arrays element by element. */
		private fun planNumbers(v: Json): Json = if (v is Json.Arr) Json.Arr(v.items.map(::planNumbers)) else Json.Num(planNumber(v))

		private fun obj(vararg fields: Pair<String, Json>): Json = Json.Obj(linkedMapOf(*fields))

		private fun rangeJson(v: List<Json>, what: String): Json {
			if (v.size != 4) throw MarklessDecodeError("$what: expected minX, maxX, minY and maxY")
			return obj("minX" to planNumbers(v[0]), "maxX" to planNumbers(v[1]), "minY" to planNumbers(v[2]), "maxY" to planNumbers(v[3]))
		}

		/** Dragon's border operations of a box, [[origin x, y], [width, height], widths, [[op, side, alpha, antialias, points]]], in the export's shape. */
		private fun planBorderOps(v: Json, what: String): Json {
			val p = v.arr("$what.borderOps")
			if (p.size != 4) throw MarklessDecodeError("$what: expected origin, size, widths and border operations")
			val origin = p[0].arr(what).map(::planNumber)
			val size = p[1].arr(what).map(::planNumber)
			if (origin.size != 2 || size.size != 2) throw MarklessDecodeError("$what: expected a border origin and size")
			return obj(
				"origin" to obj("x" to Json.Num(origin[0]), "y" to Json.Num(origin[1])),
				"size" to obj("width" to Json.Num(size[0]), "height" to Json.Num(size[1])),
				"widths" to planNumbers(p[2]),
				"ops" to Json.Arr(p[3].arr(what).map { op ->
					val o = op.arr("$what.ops[]")
					if (o.size != 5) throw MarklessDecodeError("$what: expected op, side, alpha, antialias and points")
					obj("op" to o[0], "side" to o[1], "alpha" to planNumbers(o[2]), "antialias" to o[3], "points" to planNumbers(o[4]))
				}),
			)
		}

		/** A route's `plan` when the build wrote the plan in its own file: its text, each plan entry's inline boxes, and a factored page's groups' `first` and `owned`. */
		private class PlanFile(val text: PlanText, val inline: List<Set<String>>, val groups: List<Pair<Int, List<String>>>)

		private fun planFile(p: Map<String, Json>, what: String, read: ((String) -> ByteArray)?): PlanFile {
			p.only(setOf("version", "file", "scan", "assignments", "entries", "inlineBoxes", "entryVariants", "groups"), what)
			val ints = { key: String -> p[key]?.arr("$what.$key")?.map { it.num("$what.$key[]").toInt() } }
			val reader = read ?: throw MarklessDecodeError("$what names a file, and none can be read")
			val bytes = reader(p.field("file", what).str("$what.file"))
			val scan = p["scan"]?.str("$what.scan")?.let { name -> PlanScan(name, reader(name)) }
			val list = ints("assignments")?.let { if (it.size != 2) throw MarklessDecodeError("$what.assignments: expected the entry list's start and end") else it[0] to it[1] }
			val text = PlanText.file(bytes, list, (ints("entries") ?: emptyList()).toIntArray(), what, scan)
			val variants = p["inlineBoxes"]?.arr("$what.inlineBoxes")?.mapIndexed { v, ids -> ids.arr("$what.inlineBoxes[$v]").map { it.str("$what.inlineBoxes[$v][]") }.toSet() }
			val inline = variants?.let { vs ->
				val of = ints("entryVariants") ?: throw MarklessDecodeError("$what.inlineBoxes: no entryVariants")
				if (of.size != (text.entries?.size ?: 0)) throw MarklessDecodeError("$what.entryVariants names ${of.size} plan entries; the plan has ${text.entries?.size ?: 0}")
				of.map { vs.getOrNull(it) ?: throw MarklessDecodeError("$what.entryVariants names variant $it; the plan has ${vs.size}") }
			} ?: emptyList()
			val groups = p["groups"]?.arr("$what.groups")?.mapIndexed { k, g ->
				val o = g.obj("$what.groups[$k]")
				o.only(setOf("first", "owned"), "$what.groups[$k]")
				o.field("first", "$what.groups[$k]").num("first").toInt() to o.field("owned", "$what.groups[$k]").arr("owned").map { it.str("$what.groups[$k].owned[]") }
			} ?: emptyList()
			return PlanFile(text, inline, groups)
		}

		/** A target's or route's optional `plan` and `planNames`. */
		private fun withPlan(style: StyleExport, t: Map<String, Json>, what: String, read: ((String) -> ByteArray)? = null): StyleExport {
			// Per assignment, the plan entry it lays out as: its own, or the one its interaction state's level names (shared by alike states).
			val entryOf = MutableList(style.assignments.size) { it }
			val levels = t["interaction"]?.obj("$what.interaction")?.get("levels")?.arr("$what.interaction.levels") ?: emptyList()
			for ((i, level) in style.interaction.withIndex())
				levels[i].obj("$what.interaction.levels[$i]")["planAssignments"]?.arr("$what.interaction.levels[$i].planAssignments")?.forEachIndexed { s, p -> entryOf[level.entries[s]] = p.num("$what.interaction.levels[$i].planAssignments[]").toInt() }
			var entryCount: Int? = null
			val file = t["plan"]?.obj("$what.plan")?.takeIf { "file" in it }?.let { planFile(it, "$what.plan", read) }
			if (file != null && file.groups.isNotEmpty()) throw MarklessDecodeError("$what.plan has groups; only a factored page's plan has them")
			val plan = t["plan"]?.let { p ->
				val version = p.obj("$what.plan").field("version", "$what.plan").str("$what.plan.version")
				if (version != PLAN_VERSION) throw MarklessDecodeError("$what.plan is $version; this host reads $PLAN_VERSION")
				val source = file?.text ?: LinkedHashMap(p.obj("$what.plan")).let { fields ->
					val entries = fields.remove("assignments")?.arr("$what.plan.assignments")?.map { it.text() }
					PlanText.json(Json.Obj(fields).text(), entries)
				}
				val entries = source.entries
				entryCount = entries?.size
				entryOf.firstOrNull { entries != null && it !in entries.indices }?.let { throw MarklessDecodeError("$what: an assignment lays out as plan entry $it, which the plan does not have") }
				// Dragon's planSameLayout names plan entries, as entryOf does, so both index the entries kept once.
				LayoutPlan(source, entryOf = entries?.let { entryOf }, same = sameLayout(t, entries?.size, what))
			}
			if (plan == null && "planSameLayout" in t) throw MarklessDecodeError("$what.planSameLayout: the export has no plan")
			val perEntry = t["planNames"]?.arr("$what.planNames")?.mapIndexed { a, assignment ->
				assignment.arr("$what.planNames[$a]").associate { pair ->
					val n = pair.arr("$what.planNames[$a][]")
					if (n.size != 2) throw MarklessDecodeError("$what.planNames[$a]: expected a Dragon id and the export's id")
					n[0].str("$what.planNames[$a][][0]") to n[1].str("$what.planNames[$a][][1]")
				}
			}
			val entries = entryCount ?: style.assignments.size
			if (perEntry != null && perEntry.size != entries) throw MarklessDecodeError("$what.planNames names ${perEntry.size} plan entries; the export has $entries")
			val names = perEntry?.let { n -> entryOf.map { n[it] } } ?: emptyList()
			val repeats = planRepeats(t, what)
			val anim = t["anim"]?.let { a ->
				if (plan == null) throw MarklessDecodeError("$what.anim: animator tables need a layout plan")
				a.obj("$what.anim")
				a.text()
			}
			if (plan == null) style.assignments.firstNotNullOfOrNull { a -> a.nodes.firstOrNull { it.drawsSelectArrow } }?.let {
				throw MarklessDecodeError("$what: \"${it.id}\" draws a drop-down arrow, whose geometry only Dragon's plan layout gives, and the export has no plan")
			}
			if (plan == null) style.assignments.firstNotNullOfOrNull { a -> a.nodes.firstOrNull { it.drawsCheckbox } }?.let {
				throw MarklessDecodeError("$what: \"${it.id}\" draws a themed checkbox, whose marks only Dragon's plan layout gives, and the export has no plan")
			}
			val inline = (file?.inline ?: t["plan"]?.let { inlineBoxes(it, "$what.plan") })?.takeIf { it.isNotEmpty() }?.let { boxes -> entryOf.map { boxes[it] } }?.mapIndexed { a, ids ->
				val renamed = names.getOrNull(a) ?: emptyMap()
				ids.map { renamed[it] ?: it }.toSet()
			} ?: emptyList()
			return style.copy(plan = plan, planNames = names, planRepeats = repeats, anim = anim, inlineBoxes = inline)
		}

		/** Each plan assignment's variant's layout tree, read for the boxes it gives no border box: kind `inline`, and `br` (Dragon ids). */
		private fun inlineBoxes(plan: Json, what: String): List<Set<String>> {
			fun collect(box: Json, at: String, into: MutableSet<String>) {
				val o = box.obj(at)
				if (o.field("kind", at).str("$at.kind") in BORDERLESS_PLAN_KINDS) into.add(o.field("id", at).str("$at.id"))
				o["children"]?.arr("$at.children")?.forEachIndexed { i, child -> collect(child, "$at.children[$i]", into) }
			}
			val p = plan.obj(what)
			if ("variants" !in p) return emptyList()
			val variants = p.field("variants", what).arr("$what.variants").mapIndexed { v, variant ->
				mutableSetOf<String>().also { collect(variant.obj("$what.variants[$v]").field("root", "$what.variants[$v]"), "$what.variants[$v].root", it) }
			}
			return p.field("assignments", what).arr("$what.assignments").mapIndexed { a, assignment ->
				val index = assignment.obj("$what.assignments[$a]").field("variant", "$what.assignments[$a]").num("$what.assignments[$a].variant").toInt()
				variants.getOrNull(index) ?: throw MarklessDecodeError("$what.assignments[$a] names variant $index; the plan has ${variants.size}")
			}
		}

		fun decode(bytes: ByteArray, target: String = "android"): StyleExport {
			val root = Json.parse(bytes).obj("style export")
			val schema = root.field("schema", "style export").str("schema")
			if (schema != STYLE_EXPORT_SCHEMA && schema != STYLE_EXPORT_SCHEMA_0 && schema != STYLE_EXPORT_SCHEMA_GROUPS) throw MarklessDecodeError("unknown style export schema \"$schema\" (this host reads $STYLE_EXPORT_SCHEMA_0, $STYLE_EXPORT_SCHEMA and $STYLE_EXPORT_SCHEMA_GROUPS)")
			val t = root.field("targets", "style export").obj("targets").field(target, "targets").obj("targets.$target")
			val backend = t.field("backend", target).str("backend")
			if (backend != ANDROID_BACKEND) throw MarklessDecodeError("style export backend is \"$backend\", not $ANDROID_BACKEND")
			val viewport = t.field("viewport", target).obj("viewport")
			val dpr = t.field("dpr", target).num("dpr")
			val width = viewport.field("width", "viewport").num("width")
			val height = viewport.field("height", "viewport").num("height")
			if (schema == STYLE_EXPORT_SCHEMA_0) {
				val nodes = t.field("nodes", target).arr("nodes").mapIndexed { n, v -> node(v, "nodes[$n]") { w, what -> writes(w, what) } }
				return StyleExport(dpr, width, height, emptyList(), 0, listOf(Assignment(emptyMap(), nodes)), listOf(emptyList()))
			}
			// Dragon's reason, for this target, when it leaves the page's scroll range undecided.
			val undecided = root["warnings"]?.arr("warnings")?.map { it.obj("warnings[]") }?.firstOrNull { w ->
				w.field("code", "warning").str("code") == "DRAGON_PAGE_SCROLL_UNDECIDED" && w.field("message", "warning").str("message").startsWith("$target: ")
			}?.let { it.getValue("message").str("message").removePrefix("$target: ") }
			if (t["groups"] != null) {
				if (schema != STYLE_EXPORT_SCHEMA_GROUPS) throw MarklessDecodeError("$target has groups, which only a $STYLE_EXPORT_SCHEMA_GROUPS export has")
				return grouped(t, target, dpr, width, height, undecided, nodeOf = { v, what -> node(v, what) { w, at -> writes(w, at) } }).copy(systemFaces = root["systemFonts"]?.let { systemFaces(it, target) } ?: emptyMap())
			}
			val style = withPlan(program(t, target, dpr, width, height, undecided, nodeOf = { v, what -> node(v, what) { w, at -> writes(w, at) } }).copy(systemFaces = root["systemFonts"]?.let { systemFaces(it, target) } ?: emptyMap()), t, target)
			val slots = root["slots"]?.let { exportSlots(it) } ?: return style
			if (slots.isNotEmpty() && style.plan == null) throw MarklessDecodeError("style export has slots but $target has no layout plan to apply them")
			return style.copy(slots = slots)
		}

		/** The export's `slots`: each slot Dragon's plan reads, once, with the finite value it is laid out at. */
		private fun exportSlots(v: Json): List<ExportSlot> {
			val seen = HashSet<String>()
			return v.arr("slots").mapIndexed { n, x ->
				val what = "slots[$n]"
				val o = x.obj(what)
				o.only(setOf("id", "initial", "integer"), what)
				val id = o.field("id", what).str("$what.id")
				if (!seen.add(id)) throw MarklessDecodeError("$what lists slot $id twice")
				val integer = o["integer"]?.let { if (it != Json.Bool(true)) throw MarklessDecodeError("$what.integer must be true") else true } ?: false
				val initial = o.field("initial", what).num("$what.initial")
				if (!initial.isFinite() || (integer && initial != Math.rint(initial))) throw MarklessDecodeError("$what.initial is $initial, not a ${if (integer) "whole" else "finite"} number")
				ExportSlot(id, initial, integer)
			}
		}

		/** `systemFonts`: each system face with this target's file, face index and axes; an entry without this target is an error, except another platform's fallback face (`fallback: true`), which this target's runs never name. */
		private fun systemFaces(v: Json, target: String): Map<String, SystemFace> {
			val out = LinkedHashMap<String, SystemFace>()
			for ((n, e) in v.arr("systemFonts").withIndex()) {
				val what = "systemFonts[$n]"
				val o = e.obj(what)
				o.only(setOf("id", "fallback", "ios", "android"), what)
				val id = o.field("id", what).str("$what.id")
				if (!id.startsWith("system:")) throw MarklessDecodeError("$what.id \"$id\" is not a system face id")
				if (id in out) throw MarklessDecodeError("$what lists $id twice")
				val fallback = o["fallback"]?.let { if (it != Json.Bool(true)) throw MarklessDecodeError("$what.fallback must be true") else true } ?: false
				val f = (o[target] ?: if (fallback) continue else throw MarklessDecodeError("$what ($id) has no $target face")).obj("$what.$target")
				f.only(setOf("file", "index", "axes", "sha256"), "$what.$target")
				val file = f.field("file", what).str("$what.$target.file")
				if (file.isEmpty() || file.contains('/') || file.startsWith(".")) throw MarklessDecodeError("$what.$target.file \"$file\" is not a file name in /system/fonts")
				val index = f.field("index", what).num("$what.$target.index")
				if (index < 0 || index != Math.floor(index)) throw MarklessDecodeError("$what.$target.index is $index, not a face index")
				f.field("sha256", what).str("$what.$target.sha256")
				val axes = f.field("axes", what).obj("$what.$target.axes").mapValues { (tag, x) ->
					if (tag.length != 4) throw MarklessDecodeError("$what.$target.axes names \"$tag\", not a four-letter axis tag")
					x.num("$what.$target.axes.$tag")
				}
				out[id] = SystemFace(file, index.toInt(), axes)
			}
			return out
		}

		/** One target's states, assignments and next table; [nodeOf] reads an assignment's node entry. */
		private fun program(t: Map<String, Json>, target: String, dpr: Double, width: Double, height: Double, undecided: String?, nodeOf: (Json, String) -> StyledNode, read: ((String) -> ByteArray)? = null): StyleExport {
			val states = t.field("states", target).arr("states").mapIndexed { n, v ->
				val o = v.obj("states[$n]")
				StyleState(o.field("key", "states[$n]").str("key"), o.field("domain", "states[$n]").arr("domain").map { scalar(it, "states[$n].domain[]") })
			}
			val decode = { a: Int, v: Json ->
				val o = v.obj("assignments[$a]")
				val values = o.field("values", "assignments[$a]").obj("values").mapValues { (k, x) -> scalar(x, "assignments[$a].values.$k") }
				val canvas = o["canvas"]?.let { color(it, "assignments[$a].canvas") }
				if (canvas != null && canvas.alpha != 255) throw MarklessDecodeError("assignments[$a].canvas is not opaque")
				val body = o["bodyBackground"]?.takeIf { it != Json.Null }?.let { color(it, "assignments[$a].bodyBackground") }
				if (body != null && body.alpha != 255) throw MarklessDecodeError("assignments[$a].bodyBackground is not opaque")
				Assignment(values, placingRuntimeImages(o.field("nodes", "assignments[$a]").arr("nodes").mapIndexed { n, x -> nodeOf(x, "assignments[$a].nodes[$n]") }, exported = true), canvas, body, o["pageScroll"]?.let { range(it, "assignments[$a].pageScroll") })
			}
			val assignments = t.field("assignments", target).arr("assignments").mapIndexed(decode).toMutableList()
			val initial = t.field("initial", target).num("initial").toInt()
			val next = t.field("next", target).arr("next").map { row -> row.arr("next[]").map { col -> col.arr("next[][]").map { it.num("next[][][]").toInt() } } }
			if (initial !in assignments.indices) throw MarklessDecodeError("style export initial $initial names no assignment")
			if (next.size != assignments.size || next.any { r -> r.size != states.size || r.withIndex().any { (si, c) -> c.size != states[si].domain.size || c.any { it != -1 && it !in assignments.indices } } }) throw MarklessDecodeError("style export next table does not match its assignments and states")
			// Each assignment's interaction states are entries after the assignments, in level then state order, as the plan's are.
			// States in their own file (`interaction.states`): each read and decoded when its entry is first read.
			val later = ArrayList<IntRange>()
			var stateBytes: ByteArray? = null
			var offsetCount = 0
			val interaction = t["interaction"]?.let { v ->
				val io = v.obj("$target.interaction").also { it.only(setOf("levels", "states"), "$target.interaction") }
				val offsets = io["states"]?.let { s ->
					val so = s.obj("$target.interaction.states")
					so.only(setOf("file", "offsets"), "$target.interaction.states")
					stateBytes = (read ?: throw MarklessDecodeError("$target.interaction.states names a file, and none can be read"))(so.field("file", target).str("$target.interaction.states.file"))
					val what = "$target.interaction.states.offsets[]"
					so.field("offsets", target).arr("$target.interaction.states.offsets").map { it.num(what).toInt() }.also { o ->
						if (o.firstOrNull() != 0 || o.last() != stateBytes!!.size || o.zipWithNext().any { (a, b) -> a >= b }) throw MarklessDecodeError("$target.interaction.states: the offsets do not split its file")
						offsetCount = o.size
					}
				}
				val levels = io.field("levels", target).arr("$target.interaction.levels")
				if (levels.size != next.size) throw MarklessDecodeError("$target.interaction has ${levels.size} levels for ${next.size} assignments")
				levels.mapIndexed { i, l ->
					val at = "$target.interaction.levels[$i]"
					val o = l.obj(at)
					o.only(setOf("tables", "addresses", "states", "matches", "rows", "planAssignments"), at)
					val states = if (offsets == null) o.field("states", at).arr("$at.states") else emptyList()
					val count = if (offsets == null) states.size else o.field("states", at).num("$at.states").toInt()
					val entries = if (offsets == null) states.map { st -> assignments.size.also { assignments.add(decode(it, st)) } } else (0 until count).map {
						if (later.size + 1 >= offsets.size) throw MarklessDecodeError("$at: more states than the states file holds")
						later.add(offsets[later.size] until offsets[later.size + 1])
						assignments.size + later.size - 1
					}
					o["planAssignments"]?.let { p -> val planned = p.arr("$at.planAssignments"); if (planned.size != entries.size || planned.any { it.num("$at.planAssignments[]").toInt() < levels.size }) throw MarklessDecodeError("$at: each state needs a plan entry after the assignments'") }
					InteractionLevel(
						o.field("tables", at).text(),
						o.field("addresses", at).arr("$at.addresses").map { it.str("$at.addresses[]") },
						o["rows"]?.obj("$at.rows")?.mapValues { (_, r) -> r.str("$at.rows[]") } ?: emptyMap(),
						entries,
					)
				}
			} ?: emptyList()
			val bytes = stateBytes
			if (bytes != null && later.size + 1 != offsetCount) throw MarklessDecodeError("$target.interaction.states: the file holds states no level names")
			val entries: List<Assignment> = if (bytes == null) assignments else {
				val eager = assignments.toList()
				LazyList(eager.size + later.size) { k ->
					if (k < eager.size) eager[k] else {
						val range = later[k - eager.size]
						val state = Json.parse(bytes.copyOfRange(range.first, range.last + 1))
						if ("pageScroll" in state.obj("interaction state")) throw MarklessDecodeError("$target: a state in the states file has a page scroll range")
						decode(k, state).also { if (it.canvas == null) throw MarklessDecodeError("$target interaction state ${k - eager.size} has no canvas") }
					}
				}
			}
			return StyleExport(dpr, width, height, states, initial, entries, next, t["bands"]?.let { bands(it, "$target.bands") }, undecided, interaction = interaction)
		}

		/** One factored table's assignment: its values, nodes (a group's, only those it owns), its children's [order] and root paint. */
		private fun tableEntry(v: Json, what: String, nodeOf: (Json, String) -> StyledNode): Pair<Assignment, Map<String, List<String>>> {
			val o = v.obj(what)
			val values = o.field("values", what).obj("$what.values").mapValues { (k, x) -> scalar(x, "$what.values.$k") }
			val canvas = o["canvas"]?.let { color(it, "$what.canvas") }
			val body = o["bodyBackground"]?.takeIf { it != Json.Null }?.let { color(it, "$what.bodyBackground") }
			val nodes = o.field("nodes", what).arr("$what.nodes").mapIndexed { n, x -> nodeOf(x, "$what.nodes[$n]") }
			return Assignment(values, nodes, canvas, body) to order(o["order"], "$what.order")
		}

		private fun order(v: Json?, what: String): Map<String, List<String>> = v?.obj(what)?.mapValues { (parent, ids) -> ids.arr("$what.$parent").map { it.str("$what.$parent[]") } } ?: emptyMap()

		/** A factored table's interaction: per level its states (indices into the table's pool), their plan entries, and the pool. */
		private class TableInteraction(val levels: List<List<Int>>, val planAssignments: List<List<Int>>, val pool: List<SlimState>)

		private fun tableInteraction(v: Json?, what: String, nodeOf: (Json, String) -> StyledNode): TableInteraction? {
			val o = v?.obj(what) ?: return null
			o.only(setOf("levels", "states", "matches"), what)
			val pool = o.field("states", what).arr("$what.states").mapIndexed { k, st ->
				val at = "$what.states[$k]"
				val so = st.obj(at)
				SlimState(
					so.field("nodes", at).arr("$at.nodes").mapIndexed { n, x -> nodeOf(x, "$at.nodes[$n]") },
					so["removed"]?.arr("$at.removed")?.map { it.str("$at.removed[]") }?.toSet() ?: emptySet(),
					order(so["order"], "$at.order"),
					so["canvas"]?.let { color(it, "$at.canvas") },
					so["bodyBackground"]?.takeIf { it != Json.Null }?.let { color(it, "$at.bodyBackground") },
					"bodyBackground" in so,
				)
			}
			val levels = o.field("levels", what).arr("$what.levels").map { it.obj("$what.levels[]") }
			val states = levels.mapIndexed { i, l -> l.field("states", "$what.levels[$i]").arr("$what.levels[$i].states").map { x -> x.num("$what.levels[$i].states[]").toInt().also { if (it !in pool.indices) throw MarklessDecodeError("$what.levels[$i] names state $it of ${pool.size}") } } }
			val plans = levels.mapIndexed { i, l -> l["planAssignments"]?.arr("$what.levels[$i].planAssignments")?.map { it.num("$what.levels[$i].planAssignments[]").toInt() } ?: emptyList() }
			return TableInteraction(states, plans, pool)
		}

		private fun namesOf(v: Json?, what: String): List<Map<String, String>> = v?.arr(what)?.mapIndexed { a, list ->
			list.arr("$what[$a]").associate { pair ->
				val n = pair.arr("$what[$a][]")
				if (n.size != 2) throw MarklessDecodeError("$what[$a]: expected a Dragon id and the export's id")
				n[0].str("$what[$a][][0]") to n[1].str("$what[$a][][1]")
			}
		} ?: emptyList()

		/**
		 * A factored page ([STYLE_EXPORT_SCHEMA_GROUPS]): the page's table, each group's and their `product`, read as one export whose
		 * entries are the product's combinations and then each combination's interaction states. An entry's nodes are composed from
		 * the table that owns each node ([composedNodes]) when it is first read; it lays out from the page's plan entry with each group's.
		 */
		/** A factored page's `product.next`, read into one array: a page has tens of thousands of combinations. */
		private fun productNext(rows: List<Json>, widths: List<Int>, combinations: Int, at: String): List<List<List<Int>>> {
			val wrong = { MarklessDecodeError("$at: its initial combination or next table names no combination") }
			if (rows.size != combinations) throw wrong()
			val offsets = IntArray(widths.size)
			for (s in 1 until widths.size) offsets[s] = offsets[s - 1] + widths[s - 1]
			val stride = widths.sum()
			val cells = IntArray(rows.size * stride)
			// Named once: a string built per cell costs more than reading the table.
			val rowWhat = "$at.next[]"
			val columnWhat = "$at.next[][]"
			val cellWhat = "$at.next[][][]"
			rows.forEachIndexed { a, row ->
				val columns = row.arr(rowWhat)
				if (columns.size != widths.size) throw wrong()
				columns.forEachIndexed { s, column ->
					val values = column.arr(columnWhat)
					if (values.size != widths[s]) throw wrong()
					values.forEachIndexed { v, n ->
						val reached = n.num(cellWhat).toInt()
						if (reached != -1 && reached !in 0 until combinations) throw wrong()
						cells[a * stride + offsets[s] + v] = reached
					}
				}
			}
			return ProductNext(cells, offsets, widths.toIntArray(), rows.size)
		}

		/** `planSameLayout`: per plan entry, an entry no later than it that lays out as itself; null without it. */
		private fun sameLayout(t: Map<String, Json>, planEntries: Int?, what: String): List<Int>? {
			val same = t["planSameLayout"]?.arr("$what.planSameLayout")?.map { n ->
				val v = n.num("$what.planSameLayout[]")
				v.toInt().takeIf { it.toDouble() == v } ?: throw MarklessDecodeError("$what.planSameLayout: $v is not a plan entry")
			} ?: return null
			if (planEntries == null || same.size != planEntries) throw MarklessDecodeError("$what.planSameLayout names ${same.size} plan entries; the plan has ${planEntries ?: "none"}")
			same.forEachIndexed { entry, at -> if (at !in 0..entry || same[at] != at) throw MarklessDecodeError("$what.planSameLayout: plan entry $entry lays out as $at, which is not an earlier entry that lays out as itself") }
			return same
		}

		private fun planRepeats(t: Map<String, Json>, what: String): List<PlanRepeat> = t["planRepeats"]?.arr("$what.planRepeats")?.mapIndexed { i, r ->
			val o = r.obj("$what.planRepeats[$i]")
			o.only(setOf("id", "parent", "template", "in"), "$what.planRepeats[$i]")
			val template = o.field("template", "$what.planRepeats[$i]").arr("$what.planRepeats[$i].template").map { it.str("$what.planRepeats[$i].template[]") }
			if (template.isEmpty()) throw MarklessDecodeError("$what.planRepeats[$i]: a row has at least one box")
			PlanRepeat(o.field("id", "$what.planRepeats[$i]").str("id"), o.field("parent", "$what.planRepeats[$i]").str("parent"), template, o["in"]?.str("$what.planRepeats[$i].in"))
		} ?: emptyList()

		private fun grouped(t: Map<String, Json>, target: String, dpr: Double, width: Double, height: Double, undecided: String?, nodeOf: (Json, String) -> StyledNode, read: ((String) -> ByteArray)? = null): StyleExport {
			val planJson = t["plan"]?.obj("$target.plan") ?: throw MarklessDecodeError("$target: a factored page is laid out from Dragon's plan, and the export has none")
			val file = planJson.takeIf { "file" in it }?.let { planFile(it, "$target.plan", read) }
			val groupsJson = t.field("groups", target).arr("$target.groups").map { it.obj("$target.groups[]") }
			val tablesJson = listOf(t) + groupsJson
			val entries = tablesJson.mapIndexed { k, g -> g.field("assignments", "$target table $k").arr("$target table $k assignments").mapIndexed { e, a -> tableEntry(a, "$target table $k assignments[$e]", nodeOf) } }
			val interactions = tablesJson.mapIndexed { k, g -> tableInteraction(g["interaction"], "$target table $k interaction", nodeOf) }
			entries.forEachIndexed { k, es -> es.forEachIndexed { e, (a, _) -> if (a.canvas == null) throw MarklessDecodeError("$target table $k assignments[$e] has no canvas") } }
			val names = tablesJson.map { g -> namesOf(g["planNames"], "$target planNames") }
			val owner = HashMap<String, Int>()
			groupsJson.forEachIndexed { k, g -> for (o in g.field("owned", "$target.groups[$k]").arr("$target.groups[$k].owned")) o.str("$target.groups[$k].owned[]").let { if (it.startsWith("node:")) owner[it.removePrefix("node:")] = k + 1 } }
			val groupStates = groupsJson.mapIndexed { k, g -> g.field("groupStates", "$target.groups[$k]").arr("$target.groups[$k].groupStates").map { it.str("$target.groups[$k].groupStates[]") } }
			// The plan: every table's entries; a group's start at its `first`, and it gives the boxes it owns.
			val planSource: PlanText
			val planGroups: List<Pair<Int, List<String>>>
			if (file != null) {
				if (file.text.entries == null) throw MarklessDecodeError("$target.plan: a factored page's plan file has no entry list")
				planSource = file.text
				planGroups = file.groups
			} else {
				val planFields = LinkedHashMap(planJson)
				val entries = planFields.remove("assignments")?.arr("$target.plan.assignments")?.map { it.text() } ?: emptyList()
				val groups = planFields.remove("groups")?.arr("$target.plan.groups")?.map { it.obj("$target.plan.groups[]") } ?: emptyList()
				planSource = PlanText.json(Json.Obj(planFields).text(), entries, groups.map { g -> "\"owned\":${g.field("owned", "plan group").text()},\"nodes\":${g.field("nodes", "plan group").text()}" })
				planGroups = groups.map { g -> g.field("first", "$target.plan.groups[]").num("first").toInt() to g.field("owned", "plan group").arr("plan group owned").map { it.str("plan group owned[]") } }
			}
			val planEntries = planSource.entries!!
			if (planGroups.size != groupsJson.size) throw MarklessDecodeError("$target: the plan has ${planGroups.size} groups; the export has ${groupsJson.size}")
			val firsts = listOf(0) + planGroups.map { it.first }
			val boxOwner = HashMap<String, Int>()
			planGroups.forEachIndexed { k, (_, owned) -> for (id in owned) boxOwner[id] = k + 1 }
			// The product: each combination's entry per table, its transitions, and per combination its interaction level.
			val product = t.field("product", target).obj("$target.product")
			val at = "$target.product"
			val states = product.field("states", at).arr("$at.states").mapIndexed { n, v ->
				val o = v.obj("$at.states[$n]")
				StyleState(o.field("key", "$at.states[$n]").str("key"), o.field("domain", "$at.states[$n]").arr("domain").map { scalar(it, "$at.states[$n].domain[]") })
			}
			val tuples: List<List<Int>>
			val next: List<List<List<Int>>>
			if (product["tables"] != null) {
				val arithmetic = ProductArithmetic.read(product.getValue("tables"), states.map { it.domain.size }, entries.map { it.size }, at)
				tuples = arithmetic.tuples
				next = arithmetic.next
			} else {
				val tupleWhat = "$at.assignments[]"
				val tupleEntryWhat = "$at.assignments[][]"
				tuples = product.field("assignments", at).arr("$at.assignments").map { a -> a.arr(tupleWhat).map { it.num(tupleEntryWhat).toInt() } }
				if (tuples.any { it.size != tablesJson.size || it.withIndex().any { (k, e) -> e !in entries[k].indices } }) throw MarklessDecodeError("$at.assignments: a combination names an entry its table does not have")
				next = productNext(product.field("next", at).arr("$at.next"), states.map { it.domain.size }, tuples.size, at)
			}
			val initial = product.field("initial", at).num("$at.initial").toInt()
			if (initial !in tuples.indices) throw MarklessDecodeError("$at: its initial combination or next table names no combination")
			val rootPaint = product.field("rootPaint", at).num("$at.rootPaint").toInt()
			// Each distinct interaction level once (`pool`), and per combination the one it runs (`levels`).
			class PooledLevel(val tables: String, val addresses: List<String>, val rows: Map<String, String>, val states: List<List<Int>>)
			val interactionJson = product["interaction"]?.obj("$at.interaction")
			val pool = interactionJson?.field("pool", at)?.arr("$at.interaction.pool")?.mapIndexed { p, l ->
				val lo = l.obj("$at.interaction.pool[$p]")
				PooledLevel(
					lo.field("tables", at).text(),
					lo.field("addresses", at).arr("$at.interaction.pool[$p].addresses").map { it.str("address") },
					lo["rows"]?.obj("$at.interaction.pool[$p].rows")?.mapValues { (_, r) -> r.str("row") } ?: emptyMap(),
					lo.field("states", at).arr("$at.interaction.pool[$p].states").map { st -> st.arr("$at.interaction.pool[$p].states[]").map { it.num("state").toInt() } },
				)
			} ?: emptyList()
			val levelWhat = "$at.interaction.levels[]"
			val levelOf = interactionJson?.field("levels", at)?.arr("$at.interaction.levels")?.map { k ->
				k.num(levelWhat).toInt().also { if (it !in pool.indices) throw MarklessDecodeError("$at.interaction.levels: a combination names level $it of ${pool.size}") }
			}
			if (levelOf != null && levelOf.size != tuples.size) throw MarklessDecodeError("$at.interaction has ${levelOf.size} levels for ${tuples.size} combinations")
			// The entries: every combination, then each combination's interaction states in combination order, found by arithmetic
			// (a page can have millions): `firstState[a]` is combination a's first interaction state.
			val firstState = IntArray(tuples.size + 1).also { it[0] = tuples.size }
			levelOf?.forEachIndexed { a, p -> firstState[a + 1] = firstState[a] + pool[p].states.size }
			val entryCount = if (levelOf == null) tuples.size else firstState[tuples.size]
			val interaction = levelOf?.let { levels ->
				LazyList(levels.size) { a ->
					val l = pool[levels[a]]
					InteractionLevel(l.tables, l.addresses, l.rows, EntrySpan(firstState[a], l.states.size))
				}
			} ?: emptyList()
			// An entry's combination, and for an interaction state the state each table shows (null: each its entry).
			fun combinationOf(entry: Int): Int {
				if (entry < tuples.size || levelOf == null) return entry
				var low = 0
				var high = tuples.size - 1
				while (low < high) {
					val mid = (low + high + 1) / 2
					if (firstState[mid] <= entry) low = mid else high = mid - 1
				}
				return low
			}
			fun statesAt(entry: Int): List<Int>? = if (entry < tuples.size || levelOf == null) null else combinationOf(entry).let { a -> pool[levelOf[a]].states[entry - firstState[a]] }
			// What table k shows at entry e and state s (-1: the entry), and its plan entry for that.
			fun shownOf(k: Int, e: Int, s: Int): TableShown {
				val (a, o) = entries[k][e]
				val base = TableShown(a.nodes, o, a.canvas, a.body)
				if (s < 0) return base
				val ti = interactions[k] ?: throw MarklessDecodeError("$target: table $k has no interaction states")
				return shownState(base, ti.pool[ti.levels[e][s]])
			}
			fun planOf(k: Int, e: Int, s: Int): Int = if (s < 0) firsts[k] + e else (interactions[k] ?: throw MarklessDecodeError("$target: table $k has no interaction states")).planAssignments[e][s]
			// The count, not the tables' Json, so the route's parse tree is not kept.
			val tableCount = tablesJson.size
			fun statesOf(entry: Int): List<Int> = statesAt(entry) ?: List(tableCount) { -1 }
			// A combination's values, made when asked and not kept: bandTwins reads every combination's.
			fun valuesOf(a: Int): Map<String, JsValue> {
				val values = LinkedHashMap(entries[0][tuples[a][0]].first.values)
				groupStates.forEachIndexed { g, keys -> val own = entries[g + 1][tuples[a][g + 1]].first.values; for (key in keys) own[key]?.let { values[key] = it } }
				return values
			}
			val assignments = LazyList(entryCount) { entry ->
				val a = combinationOf(entry)
				val st = statesAt(entry)
				val tuple = tuples[a]
				val shown = tuple.indices.map { k -> shownOf(k, tuple[k], st?.get(k) ?: -1) }
				Assignment(valuesOf(a), placingRuntimeImages(composedNodes(shown) { id -> owner[id] ?: 0 }, exported = true), shown[rootPaint].canvas, shown[rootPaint].body)
			}
			val parts = { entry: Int -> val tuple = tuples[combinationOf(entry)]; val st = statesOf(entry); tuple.indices.map { k -> planOf(k, tuple[k], st[k]) } }
			// A combination's names: the page's entry's, then each group's where it names a box otherwise.
			val planNames = LazyList(entryCount) { entry ->
				val p = parts(entry)
				val out = HashMap(names[0].getOrNull(p[0]) ?: emptyMap())
				for (g in 1 until p.size) names[g].getOrNull(p[g] - firsts[g])?.let { out.putAll(it) }
				out as Map<String, String>
			}
			val perPlanEntry = file?.inline ?: inlineBoxes(Json.Obj(LinkedHashMap(planJson)), "$target.plan")
			val inline = LazyList(entryCount) { entry ->
				val p = parts(entry)
				val renamed = planNames[entry]
				p.indices.flatMap { k -> (perPlanEntry.getOrNull(p[k]) ?: emptySet()).filter { (boxOwner[it] ?: 0) == k } }.map { renamed[it] ?: it }.toSet()
			}
			// The animator's tables run over the combinations, each laid out from its tables' entries in the whole plan.
			val anim = t["anim"]?.let { a ->
				a.obj("$target.anim")
				a.text()
			}
			if (anim != null && file != null) throw MarklessDecodeError("$target.anim: animator tables read the plan as Dragon wrote it, and the plan is in its own file")
			val animGroups = anim?.let { Json.Obj(LinkedHashMap(planJson)).text() to product.field("assignments", at).text() }
			return StyleExport(dpr, width, height, states, initial, assignments, next, t["bands"]?.let { bands(it, "$target.bands") }, undecided,
				plan = LayoutPlan(planSource, parts, planGroups.size, boxOwner, sameLayout(t, planEntries.size, target)), planRepeats = planRepeats(t, target), anim = anim, animGroups = animGroups, planNames = planNames, interaction = interaction, inlineBoxes = inline,
				groupedValues = { entry -> valuesOf(combinationOf(entry)) }, groupedAssignment = ::combinationOf)
		}

		private fun bands(v: Json, what: String): Bands {
			val o = v.obj(what)
			o.only(setOf("atoms", "bands", "conditions"), what)
			val atoms = o.field("atoms", what).arr("$what.atoms").mapIndexed { n, a ->
				val f = a.obj("$what.atoms[$n]")
				f.only(setOf("feature", "comparisons", "keyword"), "$what.atoms[$n]")
				val feature = f.field("feature", what).str("feature")
				val comparisons = f.field("comparisons", what).arr("$what.atoms[$n].comparisons").mapIndexed { k, c ->
					val at = "$what.atoms[$n].comparisons[$k]"
					val o = c.obj(at)
					o.only(setOf("op", "value", "num", "den"), at)
					BandComparison(o.field("op", at).str("$at.op"), o.field("value", at).num("$at.value"), o.field("num", at).num("$at.num"), o.field("den", at).num("$at.den"))
				}
				if (feature == "prefers-color-scheme" && comparisons.isNotEmpty()) throw MarklessDecodeError("$what.atoms[$n]: prefers-color-scheme with comparisons")
				BandAtom(feature, f.field("keyword", what).str("keyword"), comparisons).also { if (feature == "prefers-color-scheme") it.holds(false) }
			}
			val table = o.field("bands", what).arr("$what.bands").mapIndexed { n, b -> b.arr("$what.bands[$n]").map { (it as? Json.Bool)?.value ?: throw MarklessDecodeError("$what.bands[$n] holds a non-boolean") } }
			if (table.isEmpty() || table.any { it.size != atoms.size }) throw MarklessDecodeError("$what: every band needs one truth value per atom")
			o.field("conditions", what).arr("$what.conditions").forEach { it.str("$what.conditions[]") }
			return Bands(atoms, table)
		}

		private fun range(v: Json, what: String): ScrollRange? {
			if (v == Json.Null) return null
			val o = v.obj(what)
			return ScrollRange(o.field("minX", what).num("minX"), o.field("maxX", what).num("maxX"), o.field("minY", what).num("minY"), o.field("maxY", what).num("maxY"))
		}

		/** Every route's styles in a `markless.native-app-style/0` file whose routes are all in it, by route pattern. */
		fun decodeApp(bytes: ByteArray, target: String = "android"): Map<String, StyleExport> {
			val app = openApp(bytes, target) { throw MarklessDecodeError("the app style names the file $it, and none was given to read it") }
			return app.patterns.associateWithTo(LinkedHashMap()) { app.route(it)!! }
		}

		/**
		 * A `markless.native-app-style/0` index: its write lists and nodes decoded once, and each route's styles decoded when the
		 * screen showing it asks, expanded to the export Dragon wrote for that page. A route the index names by `file` is read then
		 * with [read], so a phone holds only the pages it opens. A route absent from the file has no styles.
		 */
		fun openApp(bytes: ByteArray, target: String = "android", decoding: () -> Unit = {}, read: (String) -> ByteArray): AppStyle {
			val root = Json.parse(bytes).obj("app style")
			root.only(setOf("version", "units", "warnings", "fonts", "systemFonts", "targets"), "app style")
			val faces = root["systemFonts"]?.let { systemFaces(it, target) } ?: emptyMap()
			val version = root.field("version", "app style").str("version")
			if (version != APP_STYLE_VERSION) throw MarklessDecodeError("unknown app style version \"$version\" (this host reads $APP_STYLE_VERSION)")
			val t = root.field("targets", "app style").obj("targets").field(target, "targets").obj("targets.$target")
			t.only(setOf("backend", "viewport", "dpr", "writes", "nodes", "routes"), "targets.$target")
			val backend = t.field("backend", target).str("backend")
			if (backend != ANDROID_BACKEND) throw MarklessDecodeError("app style backend is \"$backend\", not $ANDROID_BACKEND")
			val viewport = t.field("viewport", target).obj("viewport")
			val dpr = t.field("dpr", target).num("dpr")
			val width = viewport.field("width", "viewport").num("width")
			val height = viewport.field("height", "viewport").num("height")
			val lists = t.field("writes", target).arr("writes").mapIndexed { n, w -> writes(w, "writes[$n]") }
			val listedNode = { v: Json, what: String ->
				node(v, what) { w, at ->
					val i = w.num("$at.writes")
					if (i != Math.floor(i) || i.toInt() !in lists.indices) throw MarklessDecodeError("$at.writes is $i, not an index of the app's write lists")
					lists[i.toInt()]
				}
			}
			val pool = t["nodes"]?.arr("targets.$target.nodes")?.mapIndexed { n, v -> listedNode(v, "nodes[$n]") } ?: emptyList()
			val pooled = { v: Json, what: String ->
				val i = v.num(what)
				if (i != Math.floor(i) || i.toInt() !in pool.indices) throw MarklessDecodeError("$what is $i, not an index of the app's nodes")
				pool[i.toInt()]
			}
			val entries = LinkedHashMap<String, () -> Map<String, Json>>()
			for ((n, r) in t.field("routes", target).arr("routes").withIndex()) {
				val listedAt = r.obj("routes[$n]")
				val pattern = listedAt.field("pattern", "routes[$n]").str("pattern")
				if (pattern in entries) throw MarklessDecodeError("app style lists route $pattern twice")
				val file = listedAt["file"]?.str("routes[$n].file")
				if (file != null) listedAt.only(setOf("pattern", "file"), "routes[$n]")
				entries[pattern] = {
					val o = if (file == null) listedAt else Json.parse(read(file)).obj(file)
					o.only(setOf("pattern", "component", "compiler", "readiness", "states", "initial", "next", "bands", "assignments", "sheets", "plan", "planNames", "planRepeats", "planSameLayout", "slots", "anim", "interaction", "groups", "product", "clipping", "faces"), "routes[$n]")
					if (o.field("pattern", "routes[$n]").str("pattern") != pattern) throw MarklessDecodeError("$file holds the styles of ${o.getValue("pattern").str("pattern")}, not $pattern")
					o
				}
			}
			fun decodeRouteStyle(n: Int, pattern: String, o: Map<String, Json>): StyleExport {
				val listed = { v: Json, what: String -> if (v is Json.Num) pooled(v, what) else listedNode(v, what) }
				val sheets = LinkedHashMap<String, List<SheetHeight>>()
				for ((k, sv) in (o["sheets"]?.arr("routes[$n].sheets") ?: emptyList()).withIndex()) {
					val where = "routes[$n].sheets[$k]"
					val so = sv.obj(where)
					so.only(setOf("node", "heights"), where)
					val node = so.field("node", where).str("$where.node")
					if (node in sheets) throw MarklessDecodeError("$where lists sheet $node twice")
					sheets[node] = so.field("heights", where).arr("$where.heights").mapIndexed { h, hv ->
						val at = "$where.heights[$h]"
						val ho = hv.obj(at)
						ho.only(setOf("snapPoint", "viewport", "readiness", "states", "initial", "next", "bands", "assignments", "plan", "planNames", "planRepeats", "planSameLayout", "interaction"), at)
						val hp = ho.field("viewport", at).obj("$at.viewport")
						hp.only(setOf("width", "height"), "$at.viewport")
						SheetHeight(ho.field("snapPoint", at).num("$at.snapPoint"), withPlan(program(ho, at, dpr, hp.field("width", at).num("width"), hp.field("height", at).num("height"), null, listed), ho, at))
					}.also { if (it.isEmpty() || it.map { h -> h.snapPoint }.distinct().size != it.size) throw MarklessDecodeError("$where needs one layout per resting height") }
				}
				if (o["groups"] != null) {
					if (o["slots"] != null) throw MarklessDecodeError("routes[$n] ($pattern): a factored page has no slots yet")
					return grouped(o, "routes[$n] ($pattern)", dpr, width, height, null, listed, read).copy(sheets = sheets, systemFaces = faces)
				}
				val planned = withPlan(program(o, "routes[$n] ($pattern)", dpr, width, height, null, listed, read).copy(sheets = sheets, systemFaces = faces), o, "routes[$n]", read)
				val slots = o["slots"]?.let { exportSlots(it) } ?: emptyList()
				if (slots.isNotEmpty() && planned.plan == null) throw MarklessDecodeError("routes[$n] ($pattern) has slots but no layout plan to apply them")
				// States read from their own file check their canvas when first read.
				val decoded = if (planned.assignments is LazyList<*>) planned.next.size else planned.assignments.size
				val missing = (0 until decoded).indexOfFirst { planned.assignments[it].canvas == null }
				if (missing >= 0) throw MarklessDecodeError("routes[$n] ($pattern).assignments[$missing] has no canvas")
				return planned.copy(slots = slots)
			}
			fun decodeRoute(n: Int, pattern: String, o: Map<String, Json>): StyleExport =
				decodeRouteStyle(n, pattern, o).copy(pageFaces = o["faces"]?.arr("routes[$n].faces")?.mapIndexed { k, f -> f.str("routes[$n].faces[$k]") } ?: emptyList())
			val order = entries.keys.toList()
			return AppStyle(entries.keys, { pattern -> entries[pattern]?.let { decodeRoute(order.indexOf(pattern), pattern, it()) } }, decoding)
		}

		private fun writes(v: Json, what: String): List<StyleWrite> = v.arr(what).mapIndexed { n, w -> write(w, "$what[$n]") }

		private fun node(v: Json, what: String, writesOf: (Json, String) -> List<StyleWrite>): StyledNode {
			val o = v.obj(what)
			val id = o.field("id", what).str("$what.id")
			val parent = o.field("parent", what).let { if (it == Json.Null) null else it.str("$what.parent") }
			val frame = o.field("frame", what).takeIf { it != Json.Null }?.obj("$what.frame")?.let { f -> Frame(f.field("x", what).num("x"), f.field("y", what).num("y"), f.field("width", what).num("width"), f.field("height", what).num("height")) }
			val kind = o.field("kind", what).str("$what.kind")
			if (kind !in setOf("element", "text", "anonymous")) throw MarklessDecodeError("$what has unknown node kind \"$kind\"")
			val bw = o["borderWidths"]?.takeIf { it != Json.Null }?.obj("$what.borderWidths")?.let { Edges(it.field("top", what).num("top"), it.field("right", what).num("right"), it.field("bottom", what).num("bottom"), it.field("left", what).num("left")) }
			val writes = writesOf(o.field("writes", what), id)
			val scroll = o["scrollRange"]?.let { range(it, "$what.scrollRange") }
			if ((scroll != null) != writes.any { it is StyleWrite.ScrollContainer }) throw MarklessDecodeError("$what: a scroll range comes with a scroll-container write, and only then")
			val lines = o["lines"]?.let { textLines(it, "$what.lines") }
			if (lines != null && (kind != "text" || frame == null)) throw MarklessDecodeError("$what: only a framed text node has lines")
			val text = o["text"]?.takeIf { it != Json.Null }?.str("$what.text")
			if (lines != null && text == null) throw MarklessDecodeError("$what has lines but no text")
			return StyledNode(id, parent, kind, frame, bw, writes, scroll, o["borderOps"]?.let { borderOps(it, "$what.borderOps") }, lines, text)
		}

		private fun textLines(v: Json, what: String): List<TextLine> = v.arr(what).mapIndexed { n, x ->
			val at = "$what[$n]"
			val l = x.obj(at)
			l.only(setOf("top", "baseline", "runs"), at)
			val runs = l.field("runs", at).arr("$at.runs").mapIndexed { k, r ->
				val where = "$at.runs[$k]"
				val o = r.obj(where)
				o.only(setOf("face", "size", "glyphs", "xs"), where)
				val size = o.field("size", where).num("$where.size")
				if (!(size > 0) || size.isInfinite()) throw MarklessDecodeError("$where.size is $size, not a positive size")
				val glyphs = o.field("glyphs", where).arr("$where.glyphs").map {
					val g = it.num("$where.glyphs[]")
					if (g != Math.floor(g) || g < 0 || g > 65535) throw MarklessDecodeError("$where.glyphs holds $g, not a glyph id")
					g.toInt()
				}
				val xs = o.field("xs", where).arr("$where.xs").map { it.num("$where.xs[]").also { x -> if (x.isNaN() || x.isInfinite()) throw MarklessDecodeError("$where.xs holds $x") } }
				if (glyphs.isEmpty() || xs.size != glyphs.size) throw MarklessDecodeError("$where needs one x per glyph and at least one glyph")
				GlyphRun(o.field("face", where).str("$where.face"), size, glyphs, xs)
			}
			TextLine(l.field("top", at).num("$at.top"), l.field("baseline", at).num("$at.baseline"), runs)
		}

		private fun borderOps(v: Json, what: String): BorderOps {
			val o = v.obj(what)
			o.only(setOf("origin", "size", "widths", "ops"), what)
			val origin = o.field("origin", what).obj("$what.origin")
			o.field("size", what).obj("$what.size")
			if (o.field("widths", what).arr("$what.widths").size != 4) throw MarklessDecodeError("$what.widths is not four sides")
			val ops = o.field("ops", what).arr("$what.ops").mapIndexed { n, x ->
				val at = "$what.ops[$n]"
				val f = x.obj(at)
				f.only(setOf("op", "side", "alpha", "antialias", "points"), at)
				val op = f.field("op", at).str("$at.op")
				val side = f.field("side", at).num("$at.side").toInt()
				val points = f.field("points", at).arr("$at.points").map { it.num("$at.points[]") }
				val shaped = when (op) {
					"begin-layer", "end-layer", "save", "restore" -> points.isEmpty()
					"clip" -> points.size >= 6 && points.size % 2 == 0
					"fill" -> points.size >= 6 && points.size % 2 == 0 && side in 0..3
					"dot" -> points.size == 3 && side in 0..3
					else -> throw MarklessDecodeError("$at is an unknown border operation \"$op\"")
				}
				if (!shaped) throw MarklessDecodeError("$at ($op) has the wrong points or side")
				val antialias = f.field("antialias", at).let { if (it is Json.Bool) it.value else throw MarklessDecodeError("$at.antialias is not true or false") }
				BorderOp(op, side, f.field("alpha", at).num("$at.alpha"), antialias, points)
			}
			return BorderOps(origin.field("x", what).num("$what.origin.x"), origin.field("y", what).num("$what.origin.y"), ops)
		}

		private fun scalar(v: Json, what: String): JsValue = when (v) {
			is Json.Bool -> JsValue.Bool(v.value)
			is Json.Num -> JsValue.Num(v.value)
			is Json.Str -> JsValue.Str(v.value)
			Json.Null -> JsValue.Null
			else -> throw MarklessDecodeError("$what is not a scalar")
		}

		private fun color(v: Json, what: String): Rgba {
			val c = v.obj(what)
			fun channel(k: String): Int {
				val x = c.field(k, what).num("$what.$k")
				if (x != Math.floor(x) || x < 0 || x > 255) throw MarklessDecodeError("$what.$k is $x, not a byte")
				return x.toInt()
			}
			return Rgba(channel("r"), channel("g"), channel("b"), channel("alpha"))
		}

		private fun key(o: Map<String, Json>, expected: String, what: String) {
			val actual = o.field("key", what).str("$what.key")
			if (actual != expected) throw MarklessDecodeError("$what: ${o.field("kind", what).str("kind")} write with key $actual, expected $expected")
		}

		private fun length(v: Json, what: String): TransformLength {
			val o = v.obj(what)
			o.only(setOf("kind", "px", "percent"), what)
			val kind = o.field("kind", what).str("$what.kind")
			if (kind != "px" && kind != "percent" && kind != "calc") throw MarklessDecodeError("$what: transform length kind \"$kind\" is not px, percent or calc")
			return TransformLength(kind, o.field("px", what).num("$what.px"), o.field("percent", what).num("$what.percent"))
		}

		private fun write(v: Json, what: String): StyleWrite {
			val o = v.obj(what)
			return when (val kind = o.field("kind", what).str("$what.kind")) {
				"background-color" -> StyleWrite.BackgroundColor(color(o.field("color", what), "$what.color"))
				"border-widths" -> StyleWrite.BorderWidths
				"border-styles" -> StyleWrite.BorderStyles(o.field("styles", what).arr("styles").map { it.str("$what.styles[]") })
				"border-colors" -> StyleWrite.BorderColors(o.field("colors", what).arr("colors").map { color(it, "$what.colors[]") })
				"border-radius" -> StyleWrite.BorderRadius(o.field("lengths", what).arr("lengths").map {
					val l = it.obj("$what.lengths[]")
					val percent = l.field("percent", what) as? Json.Bool ?: throw MarklessDecodeError("$what.lengths[].percent must be a boolean")
					percent.value to l.field("value", what).num("value")
				}.also { if (it.size != 8) throw MarklessDecodeError("$what has ${it.size} radius lengths, not 8") })
				"font" -> {
					val f = o.field("font", what).obj("$what.font")
					StyleWrite.Font(f.field("family", what).str("family"), f.field("size", what).num("size"))
				}
				"text-color" -> StyleWrite.TextColor(color(o.field("color", what), "$what.color"))
				"scroll-container" -> StyleWrite.ScrollContainer((o.field("x", what) as? Json.Bool ?: throw MarklessDecodeError("$what.x must be a boolean")).value, (o.field("y", what) as? Json.Bool ?: throw MarklessDecodeError("$what.y must be a boolean")).value)
				"scroll-indicators-hidden" -> StyleWrite.ScrollIndicatorsHidden
				"padding-box-clip" -> StyleWrite.PaddingBoxClip
				"scroll-bounce" -> StyleWrite.ScrollBounce((o.field("bounceX", what) as? Json.Bool ?: throw MarklessDecodeError("$what.bounceX must be a boolean")).value, (o.field("bounceY", what) as? Json.Bool ?: throw MarklessDecodeError("$what.bounceY must be a boolean")).value)
				"clip-path-inset" -> StyleWrite.ClipPathInset(o.field("edges", what).arr("edges").map {
					val e = it.obj("$what.edges[]")
					val unit = e.field("unit", what).str("unit")
					if (unit != "px" && unit != "%") throw MarklessDecodeError("$what: clip-path inset unit $unit is not px or %")
					e.field("value", what).num("value") to (unit == "%")
				}.also { if (it.size != 4) throw MarklessDecodeError("$what has ${it.size} inset edges, not 4") })
				"clip-text" -> StyleWrite.ClipText.also { o.field("texts", what).arr("texts").forEach { t -> t.str("$what.texts[]") } }
				"paint-order" -> StyleWrite.PaintOrder(o.field("host", what).str("host"), o.field("bucket", what).num("bucket").toInt(), o.field("rank", what).num("rank").toInt(), o["layer"]?.str("$what.layer"), o["z"]?.takeIf { it != Json.Null }?.num("$what.z"))
				"box-shadow" -> {
					if (o.field("key", what) != Json.Str("dragonShadow.shadows")) throw MarklessDecodeError("$what: a box-shadow write's key is dragonShadow.shadows")
					StyleWrite.BoxShadow(o.field("shadows", what).arr("$what.shadows").mapIndexed { n, x ->
						val at = "$what.shadows[$n]"
						val sh = x.obj(at)
						fun length(k: String) = sh.field(k, at).num("$at.$k")
						Shadow((sh.field("inset", at) as? Json.Bool ?: throw MarklessDecodeError("$at.inset must be a boolean")).value, length("x"), length("y"), length("blur"), length("spread"), color(sh.field("color", at), "$at.color"))
					})
				}
				"checkbox" -> {
					// The initial checkedness; the runtime keeps the live one, which a tap changes and a re-render does not reset.
					if (o.field("checked", what) !is Json.Bool) throw MarklessDecodeError("$what.checked must be a boolean")
					val colors = o.field("colors", what).obj("$what.colors")
					val off = colors.field("unchecked", what).obj("$what.colors.unchecked")
					val on = colors.field("checked", what).obj("$what.colors.checked")
					StyleWrite.Checkbox(CheckboxColors(
						color(off.field("background", what), "$what.colors.unchecked.background"), color(off.field("border", what), "$what.colors.unchecked.border"),
						color(on.field("background", what), "$what.colors.checked.background"), color(on.field("fill", what), "$what.colors.checked.fill"), color(on.field("check", what), "$what.colors.checked.check"),
					))
				}
				"visibility" -> {
					val value = o.field("value", what).str("$what.value")
					if (value != "visible" && value != "hidden" && value != "collapse") throw MarklessDecodeError("$what: visibility $value is not visible, hidden or collapse")
					if (o.field("canvas", what) !is Json.Bool) throw MarklessDecodeError("$what.canvas must be a boolean")
					StyleWrite.Visibility(value)
				}
				"select-arrow" -> StyleWrite.SelectArrow(color(o.field("color", what), "$what.color"))
				"runtime-image" -> {
					o.only(setOf("kind", "fit", "position", "layer", "pixelated", "absent", "key", "content", "follows"), what)
					val follows = o["follows"]?.let { (it as? Json.Bool)?.value ?: throw MarklessDecodeError("$what.follows is not a boolean") } ?: false
					if (o.field("key", what).str("$what.key") != "dragonRuntimeImage") throw MarklessDecodeError("$what: a runtime-image write's key is dragonRuntimeImage")
					val fit = o.field("fit", what).str("$what.fit")
					if (fit !in setOf("fill", "contain", "cover", "none", "scale-down")) throw MarklessDecodeError("$what: object-fit $fit is not a keyword Chrome has")
					val position = o.field("position", what).arr("$what.position").map {
						val p = it.obj("$what.position[]")
						p.only(setOf("kind", "value"), "$what.position[]")
						val unit = p.field("kind", what).str("$what.position[].kind")
						if (unit != "px" && unit != "percent") throw MarklessDecodeError("$what: object-position $unit is not px or percent")
						(unit == "percent") to p.field("value", what).num("$what.position[].value")
					}
					if (position.size != 2) throw MarklessDecodeError("$what: object-position is x and y")
					if (o.field("layer", what) !is Json.Bool) throw MarklessDecodeError("$what.layer must be a boolean")
					val pixelated = (o.field("pixelated", what) as? Json.Bool ?: throw MarklessDecodeError("$what.pixelated must be a boolean")).value
					val outline = o.field("absent", what).takeIf { it != Json.Null }?.obj("$what.absent")?.let { a ->
						a.only(setOf("color", "width"), "$what.absent")
						if (a.field("width", what).num("$what.absent.width") != 1.0) throw MarklessDecodeError("$what: only a 1 device px no-image outline is drawn")
						color(a.field("color", what), "$what.absent.color")
					}
					val content = o.field("content", what).takeIf { it != Json.Null }?.obj("$what.content")?.let { c ->
						c.only(setOf("x", "y", "width", "height"), "$what.content")
						Frame(c.field("x", what).num("x"), c.field("y", what).num("y"), c.field("width", what).num("width"), c.field("height", what).num("height"))
					}
					StyleWrite.RuntimeImage(LoadedImageSpec(fit, position, pixelated, outline, content, follows))
				}
				"outline" -> {
					if (o.field("key", what) != Json.Str("dragonOutline.rings")) throw MarklessDecodeError("$what: an outline write's key is dragonOutline.rings")
					val style = o.field("style", what).str("$what.style")
					if (style !in OUTLINE_STYLES) throw MarklessDecodeError("$what: outline style $style has no native paint")
					val width = o.field("width", what).num("$what.width")
					val offset = o.field("offset", what).num("$what.offset")
					if (!(width > 0.0) || width.isInfinite() || !offset.isFinite()) throw MarklessDecodeError("$what: outline width $width or offset $offset is out of range")
					val threeD = style in listOf("groove", "ridge", "inset", "outset")
					val tones = o.field("tones", what).takeIf { it != Json.Null }?.arr("$what.tones")?.let { pair ->
						if (pair.size != 2) throw MarklessDecodeError("$what.tones: expected a lighter and a darker colour")
						color(pair[0], "$what.tones[0]") to color(pair[1], "$what.tones[1]")
					}
					if ((tones != null) != threeD) throw MarklessDecodeError("$what: a $style outline ${if (threeD) "needs" else "has no"} lighter and darker colours")
					val radii = o.field("radii", what).takeIf { it != Json.Null }?.arr("$what.radii")?.map {
						val l = it.obj("$what.radii[]")
						val percent = l.field("percent", what) as? Json.Bool ?: throw MarklessDecodeError("$what.radii[].percent must be a boolean")
						percent.value to l.field("value", what).num("$what.radii[].value")
					}?.also { if (it.size != 8) throw MarklessDecodeError("$what: an outline's radii are 8 lengths, not ${it.size}") }
					StyleWrite.Outline(style, width, offset, color(o.field("color", what), "$what.color"), tones, radii, o.field("layer", what).str("$what.layer"))
				}
				"transform" -> {
					o.only(setOf("kind", "ops", "origin", "key"), what)
					key(o, "dragonTransform", what)
					val functions = o.field("ops", what).arr("$what.ops").mapIndexed { n, x ->
						val at = "$what.ops[$n]"
						val f = x.obj(at)
						f.only(setOf("fn", "x", "y", "angle", "sx", "sy"), at)
						val fn = f.field("fn", at).str("$at.fn")
						if (fn !in TRANSFORM_FUNCTIONS) throw MarklessDecodeError("$at: transform function \"$fn\" is not one of $TRANSFORM_FUNCTIONS")
						TransformFunction(fn, length(f.field("x", at), "$at.x"), length(f.field("y", at), "$at.y"), f.field("angle", at).num("$at.angle"), f.field("sx", at).num("$at.sx"), f.field("sy", at).num("$at.sy"))
					}
					val origin = o.field("origin", what).obj("$what.origin")
					origin.only(setOf("x", "y"), "$what.origin")
					StyleWrite.Transform(functions, length(origin.field("x", what), "$what.origin.x"), length(origin.field("y", what), "$what.origin.y"))
				}
				"opacity" -> {
					o.only(setOf("kind", "opacity", "key"), what)
					key(o, "alpha", what)
					val opacity = o.field("opacity", what).num("$what.opacity")
					if (!(opacity >= 0 && opacity < 1)) throw MarklessDecodeError("$what: opacity $opacity is not in [0, 1)")
					StyleWrite.Opacity(opacity)
				}
				"opacity-group" -> {
					o.only(setOf("kind", "opacity", "backdrop", "painters", "after", "unstable", "key"), what)
					key(o, "dragonGroup", what)
					val opacity = o.field("opacity", what).num("$what.opacity")
					if (!(opacity > 0 && opacity < 1)) throw MarklessDecodeError("$what: opacity-group opacity $opacity is not in (0, 1)")
					val backdrop = o.field("backdrop", what).let { if (it == Json.Null) null else it.str("$what.backdrop") }
					StyleWrite.OpacityGroup(opacity, backdrop, o.field("painters", what).arr("$what.painters").map { it.str("$what.painters[]") }, o["after"]?.str("$what.after"), o["unstable"]?.arr("$what.unstable")?.map { it.str("$what.unstable[]") } ?: emptyList())
				}
				else -> throw MarklessDecodeError("$what has unknown style write kind \"$kind\"")
			}
		}
	}
}

/**
 * Where a box Dragon paints in its stacking context's order ([order]'s host) is placed so its view's siblings are that order: the
 * host when it is a view's node ([isView]), else the page's top node; null when that is [viewParent], its view's parent already.
 * A box in between that clips or scrolls would have to carry the box with it, and is refused by name, as is a box below the flow
 * (a negative z-index) placed past its parent. One in between that Dragon also paint-orders (positioned, z-index auto) is in the
 * same stacking context, ranked there with the box, and moves with nothing but the layout, whose absolute frames place both.
 */
fun stackingParent(s: StyledNode, order: StyleWrite.PaintOrder, styled: Assignment, isView: (String) -> Boolean, viewParent: String?): String? {
	val chain = ArrayList<StyledNode>()
	var cursor = s.parent
	while (cursor != null && cursor != order.host) {
		val between = styled.byId[cursor] ?: throw MarklessDecodeError("\"${s.id}\"'s stacking context ${order.host} is not an ancestor")
		chain.add(between)
		cursor = between.parent
	}
	if (cursor == null) throw MarklessDecodeError("\"${s.id}\"'s stacking context ${order.host} is not an ancestor")
	val target = if (isView(order.host)) order.host else chain.lastOrNull { isView(it.id) }?.id
	for (box in chain.takeWhile { it.id != target }) {
		if (box.writes.any { it == StyleWrite.PaddingBoxClip || it is StyleWrite.ClipPathInset || it is StyleWrite.ScrollContainer }) throw MarklessDecodeError("\"${s.id}\" paints in ${order.host}'s stacking order past ${box.id}, which clips or scrolls; not implemented on Android")
	}
	if (target == null || target == viewParent) return null
	if (order.bucket < 0) throw MarklessDecodeError("\"${s.id}\" paints below the flow of ${order.host} past ${viewParent ?: "the page"}; not implemented on Android")
	return target
}

/**
 * Dragon lays an inline formatting context out flat: each text and inline box in it is a child of its block container. [id]'s view
 * sits in its payload parent's, framed from the export's absolute origins, so its place needs nothing more; but an inline box
 * between [id] and [container] (from [parent] up its payload parents) that paints anything of its own is refused by name.
 */
fun checkFlattenedInline(id: String, parent: String, container: String, styled: Assignment, inline: Set<String>, payloadParent: (String) -> String?) {
	var cursor: String? = parent
	while (cursor != null && cursor != container && cursor.substringBefore('@') in inline) {
		val box = styled.byId[cursor] ?: return
		inlinePaint(box)?.let { throw MarklessDecodeError("\"$id\": its inline box $cursor $it, which Android does not draw on a box Dragon lays out flat in $container") }
		cursor = payloadParent(cursor)
	}
}

/** [parent], the payload parent of [id] (a row's copy `<node>@<keys>` or a node), as [styled] names it: its copy in [id]'s row or an outer row, else itself. */
fun rowCopyOf(id: String, parent: String, styled: Assignment): String =
	generateSequence(id.substringAfter('@', "").ifEmpty { null }) { keys -> keys.substringBeforeLast('@', "").ifEmpty { null } }
		.map { "$parent@$it" }.firstOrNull { it in styled.byId } ?: parent

/** What an inline box paints or keeps of its own, in words; null when it is transparent, borderless and in the flow. */
private fun inlinePaint(box: StyledNode): String? {
	if (box.borderWidths?.let { listOf(it.top, it.right, it.bottom, it.left).any { w -> w != 0.0 } } == true) return "has a border"
	for (w in box.writes) when {
		w is StyleWrite.BorderStyles && w.styles.any { it != "none" && it != "hidden" } -> return "has a border"
		w is StyleWrite.BackgroundColor && w.color.alpha != 0 -> return "paints a background"
		w is StyleWrite.Outline -> return "draws an outline"
		w is StyleWrite.BoxShadow -> return "casts a shadow"
		w is StyleWrite.PaintOrder -> return "paints in a stacking order"
	}
	return null
}

/** A `next` table held in one array: combination a's column for state s starts at `a * stride + offsets[s]`. */
private class ProductNext(private val cells: IntArray, private val offsets: IntArray, private val widths: IntArray, override val size: Int) : AbstractList<List<List<Int>>>() {
	private val stride = widths.sum()

	override fun get(index: Int): List<List<Int>> {
		if (index !in 0 until size) throw IndexOutOfBoundsException("combination $index of $size")
		val row = index * stride
		return object : AbstractList<List<Int>>() {
			override val size get() = widths.size

			override fun get(index: Int): List<Int> = cells.asList().subList(row + offsets[index], row + offsets[index] + widths[index])
		}
	}
}

/**
 * A list whose rows a phone lays out (Dragon's `planRepeats`): the box its rows hang from and one row's top boxes, by Dragon id,
 * and the list whose row template holds it (`within`, Dragon's `in`): it has a copy, and its parent box a copy, in each such row.
 */
data class PlanRepeat(val id: String, val parent: String, val template: List<String>, val within: String? = null)

/**
 * One shown copy of a list: the box its rows hang from, the key its rows are listed by in [shownRows], and the keys of the outer
 * rows it sits in, each followed by `@`, which prefix its rows' copies and row keys.
 */
data class ListCopy(val parent: String, val rows: String, val prefix: String)

/** Each copy of [list] the page shows: one for a list outside any row, else one per shown row of its outer list's copies. */
fun List<PlanRepeat>.copies(list: PlanRepeat, shown: Map<String, List<LaidOutRow>>): List<ListCopy> {
	val outerId = list.within ?: return listOf(ListCopy(list.parent, list.id, ""))
	val outer = firstOrNull { it.id == outerId } ?: return emptyList()
	return copies(outer, shown).flatMap { copy ->
		(shown[copy.rows] ?: emptyList()).map { row ->
			val at = "${copy.prefix}${row.key}"
			ListCopy("${list.parent}@$at", "${list.id}@$at", "$at@")
		}
	}
}

/** A row a page shows now: its key, the assignment its own states reach from the page's, and its texts by text node id. */
data class LaidOutRow(val key: String, val assignment: Int, val texts: Map<String, String>, val slots: Map<String, Double> = emptyMap())

/** A textarea's line pitch, its first baseline below a line's top, and its padding (top, right, bottom, left), in device px. */
data class TextAreaLines(val pitch: Double, val above: Double, val insets: List<Double>)

/** A sticky box of a laid-out assignment: its export id, and its row as Dragon's plan layout wrote it (with Dragon's own id). */
data class StickyRow(val id: String, val row: Json)

/** Dragon's layout plan as JSON text: each assignment's own, and the rest of the plan, which every assignment shares. */
/**
 * An app's styles: the routes it styles, and each route's styles, decoded when [ahead] reaches it or the first time a screen
 * asks for them, whichever comes first; [decoding] is told of each decode a screen waited for.
 */
class AppStyle(val patterns: Set<String>, private val decode: (String) -> StyleExport?, private val decoding: () -> Unit = {}) {
	private val decoded = HashMap<String, StyleExport>()

	fun route(pattern: String): StyleExport? = decoded[pattern] ?: if (pattern !in patterns) null else decoding().let { decode(pattern) }?.also { decoded[pattern] = it }

	/** Decodes [pattern]'s styles before a screen asks for them. */
	fun ahead(pattern: String) {
		if (pattern in patterns && pattern !in decoded) decode(pattern)?.let { decoded[pattern] = it }
	}
}

/**
 * A plan's text as Dragon's layout reads it: [prefix], the plan entries sent, comma-separated, then [suffix]. [entries] is each
 * plan entry's text, once; a plan without entries is [prefix] alone. [whole] sends every entry. [scan] is [whole] as Dragon's
 * build read it, when the build wrote that file; [length] is [whole]'s length, a file's in bytes so it is not decoded to count it.
 */
class PlanText private constructor(prefixText: Lazy<String>, val entries: List<String>?, suffixText: Lazy<String>, wholeText: Lazy<String>?, val scan: PlanScan? = null, private val fileLength: Int? = null) {
	val prefix: String by prefixText
	private val suffix: String by suffixText
	val whole: String by wholeText ?: lazy { of(entries.orEmpty()) }
	val length: Int get() = fileLength ?: whole.length

	fun of(sent: List<String>): String = if (entries == null) prefix else "$prefix${sent.joinToString(",")}$suffix"

	companion object {
		/**
		 * A plan read as JSON: [rest] is its fields but its entries ([entries]) and, on a factored page, its groups, given as [groups]
		 * (each group's `owned` and `nodes`); each group's entries are sent as the one after the page's.
		 */
		fun json(rest: String, entries: List<String>?, groups: List<String>? = null): PlanText {
			if (entries == null) return PlanText(lazyOf(rest), null, lazyOf(""), null)
			val grouped = groups?.let { g -> ",\"groups\":[${g.mapIndexed { k, owned -> "{\"first\":${k + 1},\"count\":1,$owned}" }.joinToString(",")}]" } ?: ""
			return PlanText(lazyOf("${rest.dropLast(1)}${if (rest.length > 2) "," else ""}\"assignments\":["), entries, lazyOf("]$grouped}"), null)
		}

		/**
		 * The plan file the build wrote: the plan as it is sent whole, its entry list's contents at bytes [list] and each entry at
		 * bytes [ranges] (start, end), decoded when first read, and its [scan].
		 */
		fun file(bytes: ByteArray, list: Pair<Int, Int>?, ranges: IntArray, what: String, scan: PlanScan? = null): PlanText {
			val whole = lazy { String(bytes, Charsets.UTF_8) }
			if (list == null) {
				if (ranges.isNotEmpty()) throw MarklessDecodeError("$what: plan entries without the plan's entry list")
				return PlanText(whole, null, lazyOf(""), whole, scan, bytes.size)
			}
			val (start, end) = list
			val bounds = listOf(start) + ranges.asList() + end
			if (start < 0 || end > bytes.size || ranges.size % 2 != 0 || bounds.zipWithNext().any { (a, b) -> a > b }) throw MarklessDecodeError("$what: the plan's entry ranges are not in order inside its file")
			val texts = arrayOfNulls<String>(ranges.size / 2)
			val entries = object : AbstractList<String>() {
				override val size get() = texts.size
				override fun get(index: Int): String = texts[index] ?: String(bytes, ranges[2 * index], ranges[2 * index + 1] - ranges[2 * index], Charsets.UTF_8).also { texts[index] = it }
			}
			return PlanText(lazy { String(bytes, 0, start, Charsets.UTF_8) }, entries, lazy { String(bytes, end, bytes.size - end, Charsets.UTF_8) }, whole, scan, bytes.size)
		}
	}
}

/** A plan file as Dragon's build read it (`N.plan.scan`): the file's name in the app, for errors, and its bytes. */
class PlanScan(val name: String, val bytes: ByteArray)

/**
 * [assignments] are the plan's entries, each once; an unfactored page's assignment k lays out as entry [entryOf] (k) (alike
 * interaction states share one), a factored page's as the entries [parts] names. [same] is Dragon's `planSameLayout`, by plan entry.
 */
class LayoutPlan(private val source: PlanText, private val parts: ((Int) -> List<Int>)? = null, private val groupCount: Int = 0, private val boxOwner: Map<String, Int> = emptyMap(), private val same: List<Int>? = null, private val entryOf: List<Int>? = null) {
	private val assignments get() = source.entries

	/**
	 * The plan entries [of] sends for [entries] and [rows] ([entries]), each named by its layout class (Dragon's
	 * `planSameLayout`): two lists are equal when their entries' layout input is the same.
	 */
	fun classes(entries: Collection<Int>, rows: List<Int> = emptyList()): List<Int> {
		val sent = entries(entries, rows) ?: parts?.let { p -> p(entries.singleOrNull() ?: throw MarklessDecodeError("a factored page lays out one entry at a time")) + rows } ?: entries.toList()
		return sent.map { same?.getOrNull(it) ?: it }
	}

	/**
	 * The plan holding only the assignments of [entries], in that order. A factored page's entry is laid out from the page's plan
	 * entry and each group's ([parts]): the plan holds those, each group's entries being the one after the page's, and then the
	 * plan entries its rows are laid out from ([rows], see [rowEntry]).
	 */
	fun of(entries: Collection<Int>, rows: List<Int> = emptyList()): String {
		val all = assignments ?: return source.prefix
		return source.of(entries(entries, rows)!!.map { all[it] })
	}

	/** The plan entries [of] holds, in order: what a layout line names of the plan Dragon is sent once ([whole]); null when the plan has no entries. */
	fun entries(entries: Collection<Int>, rows: List<Int> = emptyList()): List<Int>? {
		if (assignments == null) return null
		if (parts == null && rows.isNotEmpty()) throw MarklessDecodeError("only a factored page sends its rows' plan entries apart")
		return parts?.let { p -> p(entries.singleOrNull() ?: throw MarklessDecodeError("a factored page lays out one entry at a time")) + rows } ?: entries.map { entryOf?.get(it) ?: it }
	}

	/**
	 * The plan Dragon's layout is sent once and keeps: every plan entry, a factored page's groups each holding the one after the
	 * page's as in [of]. Each layout line names the entries it lays out from ([entries]).
	 */
	val whole: String get() = source.whole

	/** [whole] as Dragon's build read it, when the build wrote it: Dragon reads that instead of the text. */
	val scan: PlanScan? get() = source.scan

	private var kept: Any? = null

	/**
	 * What [read] made of this plan ([whole], or its [scan]) when it was first laid out: Dragon's harness reads a page's plan once. A
	 * read plan costs about 30 bytes a character, so the app keeps only the plans laid out most recently, up to [KEPT_CHARS]
	 * characters and always the one asked for; a plan let go is read again if its page is laid out again. The app holds them only
	 * weakly, so a closed page's read plan goes with its export instead of filling the heap the next page is built in.
	 */
	fun kept(read: (LayoutPlan) -> Any): Any = synchronized(Kept) {
		Kept.order.removeAll { (plan, chars) ->
			val gone = plan.get().let { it == null || it === this }
			if (gone) Kept.chars -= chars
			gone
		}
		val made = kept ?: read(this).also { kept = it }
		val length = source.length
		Kept.order.addLast(java.lang.ref.WeakReference(this) to length.toLong())
		Kept.chars += length
		while (Kept.chars > KEPT_CHARS && Kept.order.size > 1) {
			val (oldest, chars) = Kept.order.removeFirst()
			oldest.get()?.kept = null
			Kept.chars -= chars
		}
		made
	}

	/** The plans that hold what they read, least recently laid out first, each with its characters. */
	private object Kept {
		val order = ArrayDeque<Pair<java.lang.ref.WeakReference<LayoutPlan>, Long>>()
		var chars = 0L
	}

	companion object {
		/** The plan characters kept read at once: about 90 MB of read plans, within a 192 MB Android heap beside the app. */
		const val KEPT_CHARS = 3_000_000L
	}

	/** What a layout line of a factored page adds after its plan: each group's entry, the one [of] sends it. */
	val groupsLine: String get() = if (parts == null) "" else ",\"groups\":[${List(groupCount) { "0" }.joinToString(",")}]"

	/**
	 * The index, in the plan [of] sends for a factored page's [entry] (whose combination is [combination]), of the plan entry a row
	 * at entry [row] is laid out from: the entry, at the row's combination, of the table that owns the row's [template] boxes.
	 * One the page's entries do not hold is added to [rows]. A row whose states change any other table is refused.
	 */
	fun rowEntry(entry: Int, combination: Int, row: Int, template: List<String>, rows: MutableList<Int>): Int =
		if (row == entry) rowTable(template) else rowEntry(entry, row, rowAt(combination, row, template), partsOf(entry), rows)

	/** [rowEntry] from the row's [at] and the plan entries of [entry] before its rows' ([sent], [partsOf]). */
	fun rowEntry(entry: Int, row: Int, at: RowAt, sent: List<Int>, rows: MutableList<Int>): Int {
		if (row == entry) return at.table
		sent.indexOf(at.own).takeIf { it >= 0 }?.let { return it }
		val i = rows.indexOf(at.own).takeIf { it >= 0 } ?: rows.size.also { rows.add(at.own) }
		return sent.size + i
	}

	/** What [rowEntry] reads of a row at entry [row] of [combination], the same at every entry of it: the table owning its boxes and that table's entry at the row. */
	class RowAt(val table: Int, val own: Int)

	fun rowAt(combination: Int, row: Int, template: List<String>): RowAt {
		val table = rowTable(template)
		val own = partsOf(row)
		val page = partsOf(combination)
		page.indices.firstOrNull { it != table && own[it] != page[it] }?.let { throw MarklessDecodeError("a row's states change table $it, which does not own the row's boxes ${template.joinToString()}") }
		return RowAt(table, own[table])
	}

	/** The plan entries a factored page's [entry] is laid out from before its rows': the page's and each group's. */
	fun partsOf(entry: Int): List<Int> = (parts ?: throw MarklessDecodeError("only a factored page lays a row out from a table's entry"))(entry)

	private fun rowTable(template: List<String>): Int {
		if (parts == null) throw MarklessDecodeError("only a factored page lays a row out from a table's entry")
		return template.map { boxOwner[it] ?: 0 }.distinct().singleOrNull() ?: throw MarklessDecodeError("a row's boxes ${template.joinToString()} belong to more than one table")
	}

	/** Whether the page's states are factored into groups, each entry a combination of the tables'. */
	val grouped: Boolean get() = parts != null

	/** The whole plan, an entry per assignment. */
	val text: String get() = of((entryOf ?: assignments)?.indices?.toList() ?: emptyList())
}
