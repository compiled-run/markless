package dev.markless.mobile.core

const val NATIVE_VIEW_VERSION = "markless.native-view/0"

/** The element id that stands for the document body, which no node has. */
const val NATIVE_DOCUMENT_BODY = "#body"

/** A JavaScript value a cell or expression holds; arrays and objects compare by identity, as `===` does. */
sealed interface JsValue {
	data object Null : JsValue
	data class Num(val value: Double) : JsValue
	data class Str(val value: String) : JsValue
	data class Bool(val value: Boolean) : JsValue
	class Arr(val items: MutableList<JsValue>) : JsValue {
		override fun toString() = "Arr$items"
	}
	class Obj(val fields: LinkedHashMap<String, JsValue>) : JsValue {
		override fun toString() = "Obj$fields"
	}

	companion object {
		/** A JSON value as JavaScript holds it after `JSON.parse`. */
		fun fromJson(j: Json): JsValue = when (j) {
			Json.Null -> Null
			is Json.Num -> Num(j.value)
			is Json.Str -> Str(j.value)
			is Json.Bool -> Bool(j.value)
			is Json.Arr -> Arr(j.items.mapTo(ArrayList(), ::fromJson))
			is Json.Obj -> Obj(j.fields.entries.associateTo(LinkedHashMap()) { it.key to fromJson(it.value) })
		}
	}
}

/** A value computed from cells with ECMAScript's meaning (see [Js]). */
sealed interface Expr {
	data class CellRef(val cell: String) : Expr
	data class Literal(val value: JsValue) : Expr
	data class Unary(val op: String, val value: Expr) : Expr
	data class Binary(val op: String, val left: Expr, val right: Expr) : Expr
	data class Logical(val op: String, val left: Expr, val right: Expr) : Expr
	data class If(val test: Expr, val whenTrue: Expr, val whenFalse: Expr) : Expr
	/** Each part is a literal string or an expression read with `String(value)`. */
	data class Template(val parts: List<Any>) : Expr
	/** `length` of a string or array, or an own property of an object. */
	/** [optional]: in an optional chain (`a?.b`), so a null object gives null, as JavaScript gives undefined. */
	data class Member(val value: Expr, val property: String, val optional: Boolean = false) : Expr
	/** An array's element at an index computed while the app runs; null when it is not an integer inside the array. */
	data class At(val index: Expr, val list: Expr) : Expr
	/** Each item, spread when [spread] (its value must be an array). */
	data class ArrayLit(val items: List<Pair<Boolean, Expr>>) : Expr
	data class ObjectLit(val entries: List<Pair<String, Expr>>) : Expr
	/** An object from its parts in order (`{ ...row, name }`): each part's own fields, a later key winning; a null part adds nothing. */
	data class Merge(val parts: List<Expr>) : Expr
	data class Method(val name: String, val target: Expr, val arguments: List<Expr>) : Expr
	/** An arrow function; only a method argument. */
	data class Lambda(val params: List<String>, val body: Expr) : Expr
	data class Local(val name: String) : Expr
	/** The current row's item of a list. */
	data class Item(val repeat: String) : Expr
	/** The current row's position in its list, from 0: a `@for`'s `index`. */
	data class Index(val repeat: String) : Expr
	data class Call(val name: String, val arguments: List<Expr>) : Expr
	/** A field of the event running the handler: an input's `value`, a dismissal's `reason` and `pressTarget`, or a pointer field. */
	data class Event(val field: String) : Expr
	/** Whether the element [node] has captured the touch [pointer] (`hasPointerCapture`). */
	data class Captures(val node: Expr, val pointer: Expr) : Expr
	/** The focused element's id, or [NATIVE_DOCUMENT_BODY] when none has focus. */
	data object Focused : Expr
	/** Whether the element [node] is [within] or inside it. */
	data class Contains(val within: Expr, val node: Expr) : Expr
	/** The element that had focus when the overlay [overlay] was last shown, or null. */
	data class FocusOrigin(val overlay: Expr) : Expr
	data class IsElement(val value: Expr) : Expr
	/** Whether a node is shown now: every @if arm around it holds. */
	data class Shown(val node: String) : Expr
	/** `document.getElementById(value)`: the first shown element whose `id` attribute is the value now, else null. */
	data class ById(val value: Expr) : Expr
	/** The element [node], in an `@if` arm, if it was on screen when the run began; else null. */
	data class Drawn(val node: String) : Expr
	/** The page's route params, an object of strings. */
	data object RouteParams : Expr
	/** The page's address as its `url` prop reads it: `{ pathname, search, hash }`, the hash always "". */
	data object RouteUrl : Expr
	/** `new FormData(form)`: the form's entries as `[name, value]` string pairs, in tree order. */
	data class FormData(val form: String) : Expr
	/** A checkbox's or radio button's checkedness now. */
	data class Checked(val node: String) : Expr
	/** A text field's text now: what a person typed since, else its `value` binding, else its `value` attribute. */
	data class Field(val node: String) : Expr
	/** A computed whose body runs in the script engine: function [fn] of the payload's script, called with [bindings]. */
	data class Script(val fn: String, val bindings: Map<String, ScriptBinding>) : Expr
}

/** What a name of a script function means where it runs: a cell it reads and writes, a state object (one cell per field), or a value it only reads. */
sealed interface ScriptBinding {
	data class Cell(val cell: String) : ScriptBinding
	data class Fields(val fields: Map<String, String>) : ScriptBinding
	data class Value(val value: Expr) : ScriptBinding
	/** A device object the component made: the script calls its methods through `call` entries. */
	data class Device(val device: String, val obj: String) : ScriptBinding
	/** A function a parent passed as a prop: the script function it names, its own names bound as `<name>.<its name>`. */
	data class Callback(val fn: String) : ScriptBinding
	/** An element, or an array of them, the function reads through proxies the host answers. */
	data class Elements(val value: Expr) : ScriptBinding
	/** A family's shared object, member by member. */
	data class Object(val members: Map<String, ScriptBinding>) : ScriptBinding
	/** A `shared()` accessor: a function that returns that object. */
	data class Shared(val members: Map<String, ScriptBinding>) : ScriptBinding
	/** A shared object's method: the script function [fn] returns it, run over its own [members] when called. */
	data class Method(val fn: String, val members: Map<String, ScriptBinding>) : ScriptBinding
	/** The page's `url` prop, which the script reads as a `URL`. */
	data object Url : ScriptBinding
}

/** A part of the engine's text that pages share, named by the build: an engine evaluates it once, before any source that runs on it. */
data class ScriptPart(val id: String, val source: String)

/** The JavaScript a payload's script ops and script computeds run, kept in the engine under [id]; [services] are the host services it uses, [shared] the parts it runs on, in order. */
data class ScriptSource(val id: String, val source: String, val services: List<String>, val shared: List<ScriptPart> = emptyList())

sealed interface TextPart {
	data class Literal(val text: String) : TextPart
	data class Value(val expr: Expr) : TextPart
}

data class ArmPlace(val branch: String, val index: Int)

/** An attribute that follows state, or (when [property]) an input's `value`, `checked` or `indeterminate`, or an option's `selected`. */
data class Binding(val name: String, val value: Expr, val property: Boolean = false)

/** A number styles read while the app runs, journalled as `slot` when it changes; [integer] when only whole numbers are allowed. */
data class StyleSlot(val id: String, val value: Expr, val integer: Boolean = false, val whenCase: StyleWhen? = null, val row: String? = null)

/** A slot evaluated, or a style shown, only while style case [case] has [value]; a hidden slot keeps its last value (0 before the first). */
data class StyleWhen(val case: String, val value: Boolean)

/** A condition a style follows: whether [value] is truthy, journalled as `state` when it changes. */
data class StyleCase(val id: String, val value: Expr)

/** A piece of a `style` that follows state: its text, or a hole naming one of the payload's slots. */
sealed interface StylePiece {
	data class Text(val text: String) : StylePiece
	data class Hole(val slot: String) : StylePiece
}

sealed interface Node {
	val id: String
	val parent: String?
	val arm: ArmPlace?
	/** The `repeat` node whose rows this node is part of. */
	val row: String?

	/** [obj]: the device object a `camera` element shows. */
	data class Element(override val id: String, val element: String, override val parent: String?, val attributes: Map<String, String> = emptyMap(), val bindings: List<Binding> = emptyList(), override val arm: ArmPlace? = null, override val row: String? = null, val obj: String? = null, val defaultStyle: DefaultStyle? = null, val drawing: Drawing? = null, val live: Live? = null, val liveFollows: LiveFollows? = null, val style: List<StylePiece>? = null, val styleWhen: StyleWhen? = null, val shape: Shape? = null) : Node
	/** [parent] is null for text at the top of the page. */
	data class Text(override val id: String, override val parent: String?, val parts: List<TextPart>, override val arm: ArmPlace? = null, override val row: String? = null) : Node
	/** An `@if` with [test] (arm 0 while truthy, arm 1 otherwise), or a chain with [tests]: the first truthy arm, else the `null` arm. */
	data class Branch(override val id: String, override val parent: String?, val test: Expr?, val arms: Int, override val arm: ArmPlace? = null, override val row: String? = null, val tests: List<Expr?>? = null) : Node
	/** A keyed list: one row per item of [list], keyed by `String()` of the item at the [key] path, or by [keyParts] joined. */
	/** [key] null: each row's key is its position (`byIndex`). */
	data class Repeat(override val id: String, override val parent: String?, val list: Expr, val key: List<String>?, override val arm: ArmPlace? = null, override val row: String? = null, val keyParts: List<Any>? = null, val itemValues: Map<String, List<JsValue>>? = null) : Node
	/** The platform's own sheet: its content is the nodes whose parent is this id, built at mount and kept; shown while [open] is truthy. */
	data class Sheet(override val id: String, override val parent: String, val open: Expr, val snapPoints: List<Double>, val dismissible: Boolean, val modal: Boolean, override val arm: ArmPlace? = null) : Node {
		override val row: String? get() = null
	}
}

/** How an element looks under the browser's default stylesheet (the payload's `defaultStyle`); applied only without a style export. */
data class DefaultStyle(
	/** "inline" or "break" when the element flows in its parent's text; null for a box. */
	val flow: String? = null,
	val bold: Boolean = false,
	val italic: Boolean = false,
	val monospace: Boolean = false,
	val size: Double = 1.0,
	/** "underline" or "line-through". */
	val line: String? = null,
	/** "sub" or "super". */
	val shift: String? = null,
	val highlight: Boolean = false,
	val quotes: Boolean = false,
	val preformatted: Boolean = false,
	val indent: Double = 0.0,
	val rule: Boolean = false,
	/** "disc" or "decimal", on a list. */
	val marker: String? = null,
	/** On a summary: a ▸ (collapsed) or ▾ (expanded) before its content, by its aria-expanded. */
	val disclosure: Boolean = false,
	/** On a center: its blocks in the middle of the line and its text centred, which what is inside inherits. */
	val center: Boolean = false,
	/** "table", "row" or "cell". */
	val table: String? = null,
)

/** An RGBA colour, each channel 0-255. */
data class Rgba(val r: Int, val g: Int, val b: Int, val alpha: Int) {
	val argb: Int get() = (alpha shl 24) or (r shl 16) or (g shl 8) or b
}

/** A shape's paint: a colour, the svg's text colour, a gradient, or none. */
sealed interface ShapePaint {
	data class Color(val color: Rgba) : ShapePaint
	data object Current : ShapePaint
	/** A padded SVG gradient, stops 0 to 1: [linear] x1 y1 x2 y2, or [radial] fx fy fr cx cy r; [transform] maps it to the shape. */
	data class Gradient(val linear: List<Double>?, val radial: List<Double>?, val offsets: List<Double>, val colors: List<Rgba>, val transform: List<Double>?) : ShapePaint
}

/** One shape: verb-coded path (0 move, 1 line, 3 cubic, 4 close), its paint and stroke, and an optional affine map [a,b,c,d,e,f]. */
data class Shape(val path: List<Double>, val fill: ShapePaint?, val evenOdd: Boolean, val stroke: ShapePaint?, val width: Double, val cap: String, val join: String, val miterLimit: Double, val transform: List<Double>?, val text: DrawingText? = null, val clip: List<List<Double>> = emptyList(), val blur: Blur? = null, val clipEvenOdd: List<Boolean> = emptyList(), val dash: List<Double>? = null, val dashOffset: Double = 0.0) {
	data class Blur(val deviation: Double, val region: List<Double>)
}

/** An SVG `<text>`: runs laid out from the pen, each chunk placed by [anchor], glyphs on [baseline] relative to the pen. */
data class DrawingText(val anchor: String, val baseline: String, val runs: List<TextRun>)

/** A run of an SVG `<text>`; [family] is serif, sans-serif or monospace, or null for the page's text font. */
data class TextRun(val text: String, val x: Double?, val y: Double?, val dx: Double?, val dy: Double?, val size: Double, val weight: Double, val family: String?, val letterSpacing: Double, val fill: ShapePaint?)

/** An inline `<svg>` compiled to shapes. */
data class Drawing(val viewBox: List<Double>?, val width: Double?, val height: Double?, val shapes: List<Shape>, val em: Boolean = false, val label: String? = null, val aspect: Aspect? = null)

/** An svg's `preserveAspectRatio`; null on [Drawing] is `xMidYMid meet`. [x] and [y] are min, mid or max. */
sealed interface Aspect {
	data object None : Aspect
	data class Align(val x: String, val y: String, val slice: Boolean) : Aspect
}

/** [Enter] is the return key in a single-line text field; [Submit] is a form's, run only by a `submit` op. [Dismiss] is a sheet's platform close or an overlay's Escape or outside press. [Idle] and [Visible] run once for each shown instance of their element: when the host is idle after it appeared, and the first time any of it is on screen. */
/** [pointer]: an event a touch raises; [touch]: one of those a host reports, from which the runtime raises the rest. */
enum class EventName(val wire: String, val pointer: Boolean = false, val touch: Boolean = false) {
	Activate("activate"), Input("input"), Focus("focus"), Blur("blur"), Keydown("keydown"), Keyup("keyup"), Paste("paste"), Dismiss("dismiss"), Cancel("cancel"), Close("close"), Enter("enter"), Submit("submit"), Idle("idle"), Visible("visible"),
	// An element instance came on screen (its attach behavior runs once for it); `detach` is that behavior's cleanup, run by the runtime when the instance leaves.
	Attach("attach"), Detach("detach"),
	PointerDown("pointerdown", true, true), PointerMove("pointermove", true, true), PointerUp("pointerup", true, true), PointerCancel("pointercancel", true, true),
	PointerOver("pointerover", true), PointerOut("pointerout", true), PointerEnter("pointerenter", true), PointerLeave("pointerleave", true),
	// A phone browser's compatibility mouse events, raised by the runtime after a tap's pointer events.
	MouseOver("mouseover", true), MouseOut("mouseout", true), MouseEnter("mouseenter", true), MouseLeave("mouseleave", true),
	MouseMove("mousemove", true), MouseDown("mousedown", true), MouseUp("mouseup", true),
	Choose("choose"),
	/** A range input let go after its value moved: the web's `change` on it. */
	Commit("commit"),
	/** A CSS animation's events on a styled page, from the host's run of Dragon's animator. */
	AnimationStart("animationstart"), AnimationIteration("animationiteration"), AnimationEnd("animationend"), AnimationCancel("animationcancel"),
	/** A long press, as Chrome on Android raises `contextmenu`: carries a [TouchPoint] for its place, and reaches each element it is inside. */
	ContextMenu("contextmenu"),
	/** A scroll box's content moved, by a drag or `scrollIntoView()`: sent at most once a frame, after the move. */
	Scroll("scroll"),
}

sealed interface Op {
	/** The cell takes the expression's value, evaluated before the write. */
	data class Assign(val cell: String, val value: Expr) : Op
	/** Opens the page at [route] with [params], each evaluated when the op runs; ops after it do not run. */
	data class Navigate(val route: String, val params: Map<String, Expr>, val replace: Boolean = false, val search: String = "") : Op
	/** A device call (`haptics.tap`); with [result], the call settles that task cell. */
	/** A device call on [obj] when it names one; [result] settles a task cell; [after] runs once the host resumes it. */
	data class Call(val call: String, val arguments: List<Expr>, val result: String?, val obj: String? = null, val after: Continuation? = null) : Op
	/** Runs [then] when [test] is truthy, else [otherwise]; the test is evaluated once, before either. */
	data class If(val test: Expr, val then: List<Op>, val otherwise: List<Op>) : Op
	/** `showModal()` ([open] true) or `close()` on a `<dialog>`: the host puts it in its top layer or takes it out. */
	data class Dialog(val node: String, val open: Boolean) : Op
	/** `focus()` or `scrollIntoView()` on the element [node] evaluates to (a fixed id is a literal), once the views show the handler's writes; null or the body does nothing. */
	data class Command(val node: Expr, val command: String, val preventScroll: Boolean) : Op
	/** Submits [form] as pressing [submitter] does (null: the return key with no submit button). */
	data class Submit(val form: String, val submitter: String?) : Op
	/** After [ms], [ops] run with each [capture] name holding the value it had when this op ran. */
	data class After(val ms: Expr, val capture: List<Pair<String, Expr>>, val ops: List<Op>) : Op
	/** A press on a checkbox (it flips) or a radio button (it is checked, the rest of its group unchecked). */
	data class Tick(val node: String) : Op
	/** Runs function [fn] of the payload's script with [bindings]; a throw or rejection writes `{ name, message }` to [catch] when there is one. */
	data class Script(val fn: String, val type: String, val bindings: Map<String, ScriptBinding>, val catch: String? = null) : Op
	/** `event.preventDefault()` in a text field's `keydown` or `paste` handler. */
	data object PreventDefault : Op
	/** `event.stopPropagation()` in a click handler: the press runs no handler of the elements around this one. */
	data object StopPropagation : Op
	/** `field.value = text` on a text field: its text becomes [value], with no input event; [node] evaluates to its id. */
	data class FieldText(val node: Expr, val value: Expr) : Op
	/** `reset` of `@catch (error, reset)`: clears [catch] and runs again each of [cells] that holds an error. */
	data class Reset(val cells: List<String>, val catch: String? = null) : Op
	/** `setPointerCapture(pointer)` on the element [node] evaluates to, or with [release] `releasePointerCapture(pointer)`. */
	data class Capture(val node: Expr, val pointer: Expr, val release: Boolean) : Op
}

/** A device call a task cell starts at mount. */
data class Task(val call: String, val arguments: List<Expr>)

/** A page's route as the router spells it (`/[fruit]`) and its param names. */
data class Route(val pattern: String, val params: List<String>) {
	/** The params of [path] when it matches the pattern: a `[name]` segment matches one URL-decoded path segment, kept as written when its escapes are malformed, as the web router does. */
	fun match(path: String): Map<String, String>? {
		val want = pattern.trim('/').split('/').filter { it.isNotEmpty() }
		val got = path.substringBefore('?').substringBefore('#').trim('/').split('/').filter { it.isNotEmpty() }
		if (want.size != got.size) return null
		val out = LinkedHashMap<String, String>()
		for ((w, g) in want.zip(got)) {
			if (w.startsWith("[...") || w.startsWith("[[")) throw MarklessDecodeError("route segment \"$w\" is not supported yet")
			val decoded = decodeSegment(g)
			if (w.startsWith("[") && w.endsWith("]")) out[w.substring(1, w.length - 1)] = decoded
			else if (w != decoded) return null
		}
		return out
	}

	/** decodeURIComponent: a malformed escape or bytes that are not UTF-8 leave [segment] as written. */
	private fun decodeSegment(segment: String): String {
		if ('%' !in segment) return segment
		val bytes = java.io.ByteArrayOutputStream()
		var i = 0
		while (i < segment.length) {
			if (segment[i] == '%') {
				val high = if (i + 2 < segment.length) HEX.indexOf(segment[i + 1].lowercaseChar()) else -1
				val low = if (high >= 0) HEX.indexOf(segment[i + 2].lowercaseChar()) else -1
				if (low < 0) return segment
				bytes.write(high * 16 + low)
				i += 3
			} else {
				val end = segment.indexOf('%', i).let { if (it < 0) segment.length else it }
				bytes.write(segment.substring(i, end).toByteArray(Charsets.UTF_8))
				i = end
			}
		}
		return try {
			Charsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bytes.toByteArray())).toString()
		} catch (e: java.nio.charset.CharacterCodingException) {
			segment
		}
	}

	private companion object {
		const val HEX = "0123456789abcdef"
	}
}

/** [device]: a live device value the host fills at mount and on change. [task]: an async device call started at mount. [row]: state of a component a list row renders, one value per row of that `repeat`, [initial] when the row is built. */
/** [clock]: the clock when the screen opened, written at mount before the first build. */
/** [async]: an async value function [AsyncValue.fn] of the payload's script computes while one of its [AsyncValue.boundaries] branches is shown; the script settles the cell. */
data class Cell(val id: String, val name: String, val initial: JsValue, val storageKey: String? = null, val styled: Boolean = false, val device: String? = null, val task: Task? = null, val obj: String? = null, val row: String? = null, val clock: Boolean = false, val first: Expr? = null, val rebuiltBy: List<Expr>? = null, val async: AsyncValue? = null, val seed: Expr? = null, val arm: ArmPlace? = null, val unset: Boolean = false, val follows: Expr? = null, val app: Boolean = false)

data class AsyncValue(val fn: String, val bindings: Map<String, ScriptBinding>, val boundaries: List<String>)
data class Event(val host: String, val event: EventName, val handler: String)
data class Handler(val id: String, val ops: List<Op>)

/** What a handler does once a device call it awaited answers: [ops] with the answer read as `{ local: as }`; when the call fails, [catch] (the nearest `@catch`'s cell) takes the error. */
data class Continuation(val id: String, val local: String, val ops: List<Op>, val catch: String? = null)

/** A device object a component makes (`const cam = camera()`); it lives while its [owner] node is shown. */
data class DeviceObject(val id: String, val device: String, val owner: String)

enum class FieldKind(val wire: String) { Text("text"), Number("number"), Checkbox("checkbox"), Radio("radio"), Hidden("hidden"), Select("select"), File("file") }

/** Why a number field fails before a submit, after a missing value; see [nativeNumberProblem]. */
sealed interface NumberProblem {
	data object BadInput : NumberProblem
	data class Underflow(val min: Double) : NumberProblem
	data class Overflow(val max: Double) : NumberProblem
	data class Step(val low: Double, val high: Double) : NumberProblem
	data class StepOne(val value: Double) : NumberProblem
}

/** Chromium's messages for a number field in one language, with `{min}`, `{max}`, `{low}`, `{high}`, `{value}` for the numbers. */
data class NumberMessages(val underflow: String, val overflow: String, val step: String, val stepOne: String, val badInput: String, val digits: String = "0123456789", val decimal: String = ".") {
	/** The message for [problem], its numbers written as Chromium writes them: no grouping, in the language's digits and mark. */
	fun message(problem: NumberProblem): String {
		fun write(value: Double) = JsString.number(value).map { if (it == '.') decimal else digits[it - '0'].toString() }.joinToString("")
		return when (problem) {
			NumberProblem.BadInput -> badInput
			is NumberProblem.Underflow -> underflow.replace("{min}", write(problem.min))
			is NumberProblem.Overflow -> overflow.replace("{max}", write(problem.max))
			is NumberProblem.Step -> step.replace("{low}", write(problem.low)).replace("{high}", write(problem.high))
			is NumberProblem.StepOne -> stepOne.replace("{value}", write(problem.value))
		}
	}
}

/** HTML's valid floating-point number. */
private val VALID_FLOAT = Regex("^-?(?:[0-9]+(?:\\.[0-9]+)?|\\.[0-9]+)(?:[eE][+-]?[0-9]+)?$")

/** A number field's value from its text, by HTML's sanitization: text that is no valid number is the empty string. */
fun nativeNumberValue(text: String): String = if (VALID_FLOAT.matches(text)) text else ""

private fun floatOf(attribute: String?): Double? = attribute?.takeIf { VALID_FLOAT.matches(it) }?.toDouble()

private fun decimalsOf(value: Double): Int {
	val written = JsString.number(value)
	val e = written.indexOf("e-")
	if (e >= 0) return written.substring(e + 2).toInt() + (written.substring(0, e).substringAfter('.', "").length)
	return written.substringAfter('.', "").length
}

/** Why a number field holding [text] fails before a submit, in Chromium's order after a missing value (as the reference's). */
fun nativeNumberProblem(text: String, min: String?, max: String?, step: String?, value: String?): NumberProblem? {
	if (text.isEmpty()) return null
	if (!VALID_FLOAT.matches(text)) return NumberProblem.BadInput
	val v = text.toDouble()
	val low = floatOf(min)
	val high = floatOf(max)
	if (low != null && v < low) return NumberProblem.Underflow(low)
	if (high != null && v > high) return NumberProblem.Overflow(high)
	if (step?.lowercase() == "any") return null
	val by = floatOf(step)?.takeIf { it > 0 } ?: 1.0
	val base = low ?: floatOf(value) ?: 0.0
	// Whole numbers at the finest decimal any of them has, so 0.1 steps do not drift.
	val scale = Math.pow(10.0, maxOf(decimalsOf(base), decimalsOf(by), decimalsOf(v)).toDouble())
	val at = Math.rint(v * scale); val from = Math.rint(base * scale); val unit = Math.rint(by * scale)
	if ((at - from) % unit == 0.0) return null
	val lowAt = from + Math.floor((at - from) / unit) * unit
	val below = lowAt / scale; val above = (lowAt + unit) / scale
	return if (high != null && above > high) NumberProblem.StepOne(below) else NumberProblem.Step(below, above)
}

data class Field(val node: String, val kind: FieldKind)

/** What the web says when a required field of each kind has no value, in one language. */
data class ValueMissing(val text: String, val checkbox: String, val radio: String)

/** Chromium's message for a text field longer than its `maxlength`, with `{max}` and `{length}` written in [digits]. */
data class TooLong(val text: String, val digits: String = "0123456789") {
	/** The message for these numbers, as Chromium writes them: no grouping, in the language's digits. */
	fun message(max: Int, length: Int): String {
		fun write(value: Int) = value.toString().map { digits[it - '0'] }.joinToString("")
		return text.replace("{max}", write(max)).replace("{length}", write(length))
	}
}

/**
 * Chromium's message for an email field whose value is not an email address, one per reason: `{value}` is the whole value,
 * `{symbol}` the first character not allowed, `{domain}` the part after the `@`.
 */
data class EmailMismatch(val noAt: String, val emptyLocal: String, val emptyDomain: String, val invalidLocal: String, val invalidDomain: String, val invalidDots: String, val other: String) {
	/** Why [value] (as [emailValue] keeps it) is not an email address, in Chromium's words, or null when it is one or is empty. */
	fun message(value: String): String? {
		if (value.isEmpty()) return null
		val at = value.indexOf('@')
		val local = if (at < 0) value else value.substring(0, at)
		val domain = if (at < 0) "" else value.substring(at + 1)
		val localChars = codePoints(local)
		if (at > 0 && localChars.all(::isLocal) && domain.split('.').all(::isLabel)) return null
		fun fill(message: String, symbol: String = "") = Regex("\\{(value|symbol|domain)\\}").replace(message) {
			when (it.groupValues[1]) { "value" -> value; "domain" -> domain; else -> symbol }
		}
		if (at < 0) return fill(noAt)
		if (at == 0) return fill(emptyLocal)
		if (domain.isEmpty()) return fill(emptyDomain)
		localChars.firstOrNull { !isLocal(it) }?.let { return fill(invalidLocal, it) }
		codePoints(domain).firstOrNull { !(isAlphanumeric(it) || it == "." || it == "-") }?.let { return fill(invalidDomain, it) }
		if (domain.startsWith(".") || domain.endsWith(".") || domain.contains("..")) return fill(invalidDots)
		return fill(other)
	}

	private companion object {
		fun codePoints(text: String): List<String> = text.codePoints().toArray().map { String(Character.toChars(it)) }
		fun isAlphanumeric(c: String) = c.length == 1 && (c[0] in 'a'..'z' || c[0] in 'A'..'Z' || c[0] in '0'..'9')
		fun isLocal(c: String) = isAlphanumeric(c) || (c.length == 1 && c[0] in ".!#$%&'*+/=?^_`{|}~-")
		fun isLabel(label: String) = label.length in 1..63 && isAlphanumeric(label.take(1)) && isAlphanumeric(label.takeLast(1)) && label.all { isAlphanumeric(it.toString()) || it == '-' }
	}
}

/** An email field's value as the web keeps it: line breaks dropped, then ASCII whitespace trimmed from both ends. */
fun emailValue(typed: String): String = typed.filter { it != '\n' && it != '\r' }.trim { it in " \t\n\r\u000C" }

/**
 * A range input's value as the web keeps it (`nativeRangeValue` in @markless/serializer): `min` 0 and `max` 100 by default
 * (a `max` below `min` is `min`); a value that is not a number is the midpoint; clamped into the range and moved to the
 * nearest step from `min` (the greater of two as near), at or below `max`; written as JavaScript writes the number.
 */
fun nativeRangeValue(value: String?, min: String?, max: String?, step: String?): String {
	val numeric = Regex("^-?(\\d+(\\.\\d+)?|\\.\\d+)([eE][-+]?\\d+)?$")
	fun number(text: String?): Double? = text?.takeIf { numeric.matches(it) }?.toDouble()
	fun places(n: Double): Int {
		val written = Js.toStr(JsValue.Num(n))
		val mantissa = written.substringBefore('e')
		val fraction = if ('.' in mantissa) mantissa.substringAfter('.').length else 0
		val exponent = if ('e' in written) written.substringAfter('e').toInt() else 0
		return maxOf(0, fraction - exponent)
	}
	val low = number(min) ?: 0.0
	val high = maxOf(low, number(max) ?: 100.0)
	val any = step?.trim()?.lowercase() == "any"
	val size = if (any) null else number(step)?.takeIf { it > 0 } ?: 1.0
	var v = minOf(high, maxOf(low, number(value) ?: (low + (high - low) / 2)))
	if (size != null) {
		val unit = Math.pow(10.0, maxOf(places(low), places(size), places(v)).toDouble())
		fun whole(n: Double) = Math.round(n * unit).toDouble()
		val stepUnits = whole(size)
		var steps = Math.floor((whole(v) - whole(low)) / stepUnits + 0.5)
		while (steps > 0 && whole(low) + steps * stepUnits > whole(high)) steps -= 1
		v = (whole(low) + steps * stepUnits) / unit
	}
	return Js.toStr(JsValue.Num(v))
}

/** A `maxlength` attribute's limit, by HTML's rules for parsing non-negative integers; null (no limit) when it has none. */
fun nativeMaxLength(attribute: String?): Int? {
	if (attribute == null) return null
	var at = 0
	while (at < attribute.length && attribute[at] in " \t\n\r\u000C") at++
	val negative = attribute.getOrNull(at) == '-'
	if (negative || attribute.getOrNull(at) == '+') at++
	val start = at
	while (at < attribute.length && attribute[at] in '0'..'9') at++
	val value = attribute.substring(start, at).toIntOrNull() ?: return null
	return if (negative && value != 0) null else value
}

/** A form's submittable fields and submit buttons, each in tree order. */
/** [opens]: a GET form on another site, whose submit opens this URL with its query replaced by the form's entries. */
data class Form(val node: String, val fields: List<Field>, val submitters: List<String>, val noValidate: Boolean = false, val authoredAriaDisabled: Boolean = false, val opens: String? = null)

/** Outputs a host reads again after an event: nodes (a text's parts, an element's bindings, a branch's tests, a list's rows, a sheet's `open`), slots, style cases and the title. */
data class ReaderSet(val nodes: List<String> = emptyList(), val slots: List<String> = emptyList(), val cases: List<String> = emptyList(), val title: Boolean = false)

/** By cell id (a row's cell without its row key), the outputs that read it; [always] read what no cell holds, after every event. */
data class Readers(val cells: Map<String, ReaderSet>, val always: ReaderSet)

data class Payload(
	val component: String,
	val route: Route?,
	val cells: List<Cell>,
	val nodes: List<Node>,
	val events: List<Event>,
	val handlers: List<Handler>,
	/** The page's `<title>` text parts, shown in the screen's action bar. */
	val title: List<TextPart>? = null,
	val objects: List<DeviceObject> = emptyList(),
	val forms: List<Form> = emptyList(),
	/** [ValueMissing] by the locale the browser shows its own text in. */
	val valueMissing: Map<String, ValueMissing> = emptyMap(),
	/** [TooLong] by the locale the browser shows its own text in. */
	val tooLong: Map<String, TooLong> = emptyMap(),
	/** [NumberMessages] by the locale the browser shows its own text in. */
	val numberMessages: Map<String, NumberMessages> = emptyMap(),
	/** [EmailMismatch] by the locale the browser shows its own text in. */
	val typeMismatch: Map<String, EmailMismatch> = emptyMap(),
	/** Present only when a handler or computed runs as JavaScript; a payload without it never starts an engine. */
	val script: ScriptSource? = null,
	/** A click handler reads where its tap landed, so the host reports touches even with no pointer handler. */
	val tapPoints: Boolean = false,
	/** The numbers element styles read, in the order a change journals them. */
	val slots: List<StyleSlot> = emptyList(),
	/** The conditions element styles follow, in payload order. */
	val styleCases: List<StyleCase> = emptyList(),
	/** A script adds listeners to the document: the host reports every touch and its moves, which bubble to them. */
	val documentEvents: Boolean = false,
	/** Which outputs read each cell; null when nothing does. */
	val readers: Readers? = null,
) {
	companion object {
		fun decode(bytes: ByteArray): Payload = decode(Json.parse(bytes))

		fun decode(json: Json): Payload {
			val root = json.obj("payload")
			root.only(setOf("version", "component", "route", "cells", "nodes", "events", "handlers", "title", "objects", "forms", "valueMissing", "tooLong", "numberMessages", "typeMismatch", "script", "tapPoints", "slots", "styleCases", "documentEvents", "readers"), "payload")
			val route = root["route"]?.obj("payload.route")?.let { r ->
				r.only(setOf("pattern", "params"), "payload.route")
				Route(r.field("pattern", "route").str("route.pattern"), r.field("params", "route").arr("route.params").map { it.str("route.params[]") })
			}
			val version = root.field("version", "payload").str("payload.version")
			if (version != NATIVE_VIEW_VERSION) throw MarklessDecodeError("unknown payload version \"$version\" (this host reads $NATIVE_VIEW_VERSION)")
			val cells = root.field("cells", "payload").arr("payload.cells").mapIndexed { n, c -> cell(c, "cells[$n]") }
			val cellIds = HashSet<String>()
			for (c in cells) if (!cellIds.add(c.id)) throw MarklessDecodeError("duplicate cell \"${c.id}\"")
			val nodes = root.field("nodes", "payload").arr("payload.nodes").mapIndexed { n, v -> node(v, "nodes[$n]") }
			val seen = HashMap<String, Node>()
			for (node in nodes) {
				val p = node.parent
				if (p != null) {
					val parent = seen[p] ?: throw MarklessDecodeError("node \"${node.id}\" names parent \"$p\" that does not precede it")
					if (parent !is Node.Element && (parent !is Node.Sheet || node is Node.Sheet)) throw MarklessDecodeError("node \"${node.id}\" has a ${parent::class.simpleName} node as its parent")
				}
				node.arm?.let { a ->
					val b = seen[a.branch] as? Node.Branch ?: throw MarklessDecodeError("node \"${node.id}\" sits in an arm of \"${a.branch}\", which is not a preceding branch")
					if (a.index < 0 || a.index >= b.arms) throw MarklessDecodeError("node \"${node.id}\" sits in arm ${a.index} of a branch with ${b.arms}")
				}
				node.row?.let { r -> if (seen[r] !is Node.Repeat) throw MarklessDecodeError("node \"${node.id}\" sits in rows of \"$r\", which is not a preceding list") }
				if (seen.put(node.id, node) != null) throw MarklessDecodeError("duplicate node \"${node.id}\"")
				for (e in readsOf(node)) for (c in cellsOf(e)) if (c !in cellIds) throw MarklessDecodeError("node \"${node.id}\" reads unknown cell \"$c\"")
			}
			for (c in cells) c.row?.let { r -> if (seen[r] !is Node.Repeat) throw MarklessDecodeError("cell \"${c.id}\" is state of rows of \"$r\", which is not a list") }
			for (c in cells) c.async?.let { a -> for (r in cellsOf(a.bindings)) if (r !in cellIds) throw MarklessDecodeError("cell \"${c.id}\" reads unknown cell \"$r\"") }
			val handlers = root.field("handlers", "payload").arr("payload.handlers").mapIndexed { n, h -> handler(h, "handlers[$n]", cellIds) }
			val handlerIds = HashSet<String>()
			for (h in handlers) if (!handlerIds.add(h.id)) throw MarklessDecodeError("duplicate handler \"${h.id}\"")
			val events = root.field("events", "payload").arr("payload.events").mapIndexed { n, e -> event(e, "events[$n]") }
			for (e in events) {
				val host = seen[e.host]
				if (e.event == EventName.Dismiss) {
					if (host !is Node.Sheet && !(host is Node.Element && OVERLAY_ATTRIBUTE in host.attributes)) throw MarklessDecodeError("dismiss event on \"${e.host}\" names no sheet or overlay")
				} else if (host !is Node.Element) throw MarklessDecodeError("event on \"${e.host}\" names no element")
				if (e.handler !in handlerIds) throw MarklessDecodeError("event on \"${e.host}\" names unknown handler \"${e.handler}\"")
			}
			val title = root["title"]?.arr("payload.title")?.mapIndexed { n, p -> part(p, "payload.title[$n]") }
			for (p in title.orEmpty()) if (p is TextPart.Value) for (c in cellsOf(p.expr)) if (c !in cellIds) throw MarklessDecodeError("the title reads unknown cell \"$c\"")
			val objects = root["objects"]?.arr("payload.objects")?.mapIndexed { n, v ->
				val o = v.obj("objects[$n]")
				o.only(setOf("id", "device", "owner"), "objects[$n]")
				val owner = o.field("owner", "objects[$n]").str("objects[$n].owner")
				if (owner !in seen) throw MarklessDecodeError("objects[$n] is owned by unknown node \"$owner\"")
				DeviceObject(o.field("id", "objects[$n]").str("objects[$n].id"), o.field("device", "objects[$n]").str("objects[$n].device"), owner)
			} ?: emptyList()
			val forms = root["forms"]?.arr("payload.forms")?.mapIndexed { n, f -> form(f, "forms[$n]") } ?: emptyList()
			for (f in forms) for (id in listOf(f.node) + f.fields.map { it.node } + f.submitters) if (seen[id] !is Node.Element) throw MarklessDecodeError("form \"${f.node}\" names \"$id\", which is not an element")
			val valueMissing = root["valueMissing"]?.obj("payload.valueMissing")?.entries?.associateTo(LinkedHashMap()) { (locale, m) ->
				val mo = m.obj("payload.valueMissing.$locale")
				mo.only(setOf("text", "checkbox", "radio"), "payload.valueMissing.$locale")
				fun text(k: String) = mo.field(k, "payload.valueMissing.$locale").str("payload.valueMissing.$locale.$k")
				locale to ValueMissing(text("text"), text("checkbox"), text("radio"))
			} ?: emptyMap()
			val tooLong = root["tooLong"]?.obj("payload.tooLong")?.entries?.associateTo(LinkedHashMap()) { (locale, m) ->
				val mo = m.obj("payload.tooLong.$locale")
				mo.only(setOf("text", "digits"), "payload.tooLong.$locale")
				val digits = mo["digits"]?.str("payload.tooLong.$locale.digits") ?: "0123456789"
				if (digits.length != 10) throw MarklessDecodeError("payload.tooLong.$locale.digits is not ten digits")
				locale to TooLong(mo.field("text", "payload.tooLong.$locale").str("payload.tooLong.$locale.text"), digits)
			} ?: emptyMap()
			val numberMessages = root["numberMessages"]?.obj("payload.numberMessages")?.entries?.associateTo(LinkedHashMap()) { (locale, m) ->
				val what = "payload.numberMessages.$locale"
				val mo = m.obj(what)
				mo.only(setOf("underflow", "overflow", "step", "stepOne", "badInput", "digits", "decimal"), what)
				fun text(key: String) = mo.field(key, what).str("$what.$key")
				val digits = mo["digits"]?.str("$what.digits") ?: "0123456789"
				if (digits.length != 10) throw MarklessDecodeError("$what.digits is not ten digits")
				locale to NumberMessages(text("underflow"), text("overflow"), text("step"), text("stepOne"), text("badInput"), digits, mo["decimal"]?.str("$what.decimal") ?: ".")
			} ?: emptyMap()
			val styleCases = root["styleCases"]?.arr("payload.styleCases")?.mapIndexed { n, v ->
				val what = "payload.styleCases[$n]"
				val o = v.obj(what)
				o.only(setOf("id", "value"), what)
				StyleCase(o.field("id", what).str("$what.id"), expr(o.field("value", what), "$what.value"))
			} ?: emptyList()
			val caseIds = HashSet<String>()
			for (c in styleCases) {
				if (!caseIds.add(c.id)) throw MarklessDecodeError("duplicate style case \"${c.id}\"")
				for (cell in cellsOf(c.value)) if (cell !in cellIds) throw MarklessDecodeError("style case \"${c.id}\" reads unknown cell \"$cell\"")
			}
			val slots = root["slots"]?.arr("payload.slots")?.mapIndexed { n, v ->
				val what = "payload.slots[$n]"
				val o = v.obj(what)
				o.only(setOf("id", "value", "integer", "when", "row"), what)
				val integer = o["integer"]?.let { if (it != Json.Bool(true)) throw MarklessDecodeError("$what.integer must be true") else true } ?: false
				StyleSlot(o.field("id", what).str("$what.id"), expr(o.field("value", what), "$what.value"), integer, o["when"]?.let { styleWhen(it, "$what.when", caseIds) }, o["row"]?.str("$what.row"))
			} ?: emptyList()
			val slotIds = HashSet<String>()
			for (s in slots) {
				if (!slotIds.add(s.id)) throw MarklessDecodeError("duplicate slot \"${s.id}\"")
				for (c in cellsOf(s.value)) if (c !in cellIds) throw MarklessDecodeError("slot \"${s.id}\" reads unknown cell \"$c\"")
			}
			for (node in nodes) if (node is Node.Element) for (p in node.style.orEmpty()) if (p is StylePiece.Hole && p.slot !in slotIds) throw MarklessDecodeError("node \"${node.id}\"'s style names unknown slot \"${p.slot}\"")
			val typeMismatch = root["typeMismatch"]?.obj("payload.typeMismatch")?.entries?.associateTo(LinkedHashMap()) { (locale, m) ->
				val mo = m.obj("payload.typeMismatch.$locale")
				val keys = listOf("noAt", "emptyLocal", "emptyDomain", "invalidLocal", "invalidDomain", "invalidDots", "other")
				mo.only(keys.toSet(), "payload.typeMismatch.$locale")
				val t = keys.map { mo.field(it, "payload.typeMismatch.$locale").str("payload.typeMismatch.$locale.$it") }
				locale to EmailMismatch(t[0], t[1], t[2], t[3], t[4], t[5], t[6])
			} ?: emptyMap()
			val script = root["script"]?.obj("payload.script")?.let { o ->
				o.only(setOf("id", "source", "services", "shared"), "payload.script")
				val services = o.field("services", "payload.script").arr("payload.script.services").map { it.str("payload.script.services[]") }
				for (s in services) if (s !in SERVICES) throw MarklessDecodeError("payload.script has unknown service \"$s\"")
				val shared = o["shared"]?.arr("payload.script.shared")?.map { part ->
					val p = part.obj("payload.script.shared[]")
					p.only(setOf("id", "source"), "payload.script.shared[]")
					ScriptPart(p.field("id", "payload.script.shared[]").str("payload.script.shared[].id"), p.field("source", "payload.script.shared[]").str("payload.script.shared[].source"))
				} ?: emptyList()
				ScriptSource(o.field("id", "payload.script").str("payload.script.id"), o.field("source", "payload.script").str("payload.script.source"), services, shared)
			}
			if (script == null) {
				val runsScript = cells.any { it.async != null || it.seed?.let(::hasScript) == true } || handlers.any { h -> scriptOps(h.ops) } || nodes.any { n -> readsOf(n).any(::hasScript) } || title.orEmpty().any { it is TextPart.Value && hasScript(it.expr) } || slots.any { hasScript(it.value) } || styleCases.any { hasScript(it.value) }
				if (runsScript) throw MarklessDecodeError("a script op or computed in a payload with no script")
			}
			for (node in nodes) if (node is Node.Element) node.styleWhen?.let { if (it.case !in caseIds) throw MarklessDecodeError("node \"${node.id}\"'s style names unknown style case \"${it.case}\"") }
			val tapPoints = root["tapPoints"]?.let { it == Json.Bool(true) || throw MarklessDecodeError("payload.tapPoints is true when present") } ?: false
			val documentEvents = root["documentEvents"]?.let { it == Json.Bool(true) || throw MarklessDecodeError("payload.documentEvents is true when present") } ?: false
			val readers = root["readers"]?.obj("payload.readers")?.let { r ->
				r.only(setOf("cells", "always"), "payload.readers")
				val nodeIds = nodes.mapTo(HashSet()) { it.id }
				val slotIds = slots.mapTo(HashSet()) { it.id }
				fun set(json: Json, what: String): ReaderSet {
					val o = json.obj(what)
					o.only(setOf("nodes", "slots", "cases", "title"), what)
					fun ids(key: String, known: Set<String>) = o[key]?.arr("$what.$key")?.map { id ->
						id.str("$what.$key[]").also { if (it !in known) throw MarklessDecodeError("$what.$key names unknown \"$it\"") }
					} ?: emptyList()
					val title = o["title"]?.let { it == Json.Bool(true) || throw MarklessDecodeError("$what.title is true when present") } ?: false
					return ReaderSet(ids("nodes", nodeIds), ids("slots", slotIds), ids("cases", caseIds), title)
				}
				val byCell = r.field("cells", "payload.readers").obj("payload.readers.cells").mapValues { (cell, v) ->
					if (cell !in cellIds) throw MarklessDecodeError("payload.readers.cells names unknown cell \"$cell\"")
					set(v, "payload.readers.cells[\"$cell\"]")
				}
				Readers(byCell, set(r.field("always", "payload.readers"), "payload.readers.always"))
			}
			return Payload(root.field("component", "payload").str("payload.component"), route, cells, nodes, events, handlers, title, objects, forms, valueMissing, tooLong, numberMessages, typeMismatch, script, tapPoints, slots, styleCases, documentEvents, readers)
		}

		private fun readsOf(node: Node): List<Expr> = when (node) {
			is Node.Text -> node.parts.filterIsInstance<TextPart.Value>().map { it.expr }
			is Node.Element -> node.bindings.map { it.value }
			is Node.Branch -> listOfNotNull(node.test) + node.tests.orEmpty().filterNotNull()
			is Node.Repeat -> listOf(node.list)
			is Node.Sheet -> listOf(node.open)
		}

		private fun hasScript(e: Expr): Boolean = when (e) {
			is Expr.Script -> true
			is Expr.Unary -> hasScript(e.value)
			is Expr.Binary -> hasScript(e.left) || hasScript(e.right)
			is Expr.Logical -> hasScript(e.left) || hasScript(e.right)
			is Expr.If -> hasScript(e.test) || hasScript(e.whenTrue) || hasScript(e.whenFalse)
			is Expr.Template -> e.parts.any { it is Expr && hasScript(it) }
			is Expr.Member -> hasScript(e.value)
			is Expr.At -> hasScript(e.index) || hasScript(e.list)
			is Expr.ArrayLit -> e.items.any { hasScript(it.second) }
			is Expr.ObjectLit -> e.entries.any { hasScript(it.second) }
			is Expr.Merge -> e.parts.any { hasScript(it) }
			is Expr.Method -> hasScript(e.target) || e.arguments.any(::hasScript)
			is Expr.Lambda -> hasScript(e.body)
			is Expr.Call -> e.arguments.any(::hasScript)
			is Expr.CellRef, is Expr.Literal, is Expr.Local, is Expr.Item, is Expr.Index, Expr.RouteParams, Expr.RouteUrl, is Expr.Event, Expr.Focused, is Expr.FormData, is Expr.Checked, is Expr.Field -> false
			is Expr.Contains -> hasScript(e.within) || hasScript(e.node)
			is Expr.Captures -> hasScript(e.node) || hasScript(e.pointer)
			is Expr.FocusOrigin -> hasScript(e.overlay)
			is Expr.IsElement -> hasScript(e.value)
			is Expr.Shown -> false
			is Expr.ById -> hasScript(e.value)
			is Expr.Drawn -> false
		}

		private fun scriptOps(ops: List<Op>): Boolean = ops.any { op ->
			when (op) {
				is Op.Script -> true
				is Op.If -> hasScript(op.test) || scriptOps(op.then) || scriptOps(op.otherwise)
				is Op.Call -> op.arguments.any(::hasScript) || op.after?.let { scriptOps(it.ops) } == true
				is Op.Assign -> hasScript(op.value)
				is Op.Navigate -> op.params.values.any(::hasScript)
				is Op.After -> hasScript(op.ms) || op.capture.any { hasScript(it.second) } || scriptOps(op.ops)
				is Op.Capture -> hasScript(op.node) || hasScript(op.pointer)
				is Op.Dialog, is Op.Command, is Op.Submit, is Op.Tick, Op.PreventDefault, Op.StopPropagation, is Op.Reset -> false
				is Op.FieldText -> hasScript(op.node) || hasScript(op.value)
			}
		}

		fun cellsOf(e: Expr): List<String> = when (e) {
			is Expr.CellRef -> listOf(e.cell)
			is Expr.Literal -> emptyList()
			is Expr.Unary -> cellsOf(e.value)
			is Expr.Binary -> cellsOf(e.left) + cellsOf(e.right)
			is Expr.Logical -> cellsOf(e.left) + cellsOf(e.right)
			is Expr.If -> cellsOf(e.test) + cellsOf(e.whenTrue) + cellsOf(e.whenFalse)
			is Expr.Template -> e.parts.filterIsInstance<Expr>().flatMap(::cellsOf)
			is Expr.Member -> cellsOf(e.value)
			is Expr.At -> cellsOf(e.index) + cellsOf(e.list)
			is Expr.ArrayLit -> e.items.flatMap { cellsOf(it.second) }
			is Expr.ObjectLit -> e.entries.flatMap { cellsOf(it.second) }
			is Expr.Merge -> e.parts.flatMap { cellsOf(it) }
			is Expr.Method -> cellsOf(e.target) + e.arguments.flatMap(::cellsOf)
			is Expr.Lambda -> cellsOf(e.body)
			is Expr.Local, is Expr.Item, is Expr.Index, Expr.RouteParams, Expr.RouteUrl -> emptyList()
			is Expr.Call -> e.arguments.flatMap(::cellsOf)
			is Expr.Event, Expr.Focused, is Expr.FormData, is Expr.Checked, is Expr.Field -> emptyList()
			is Expr.Contains -> cellsOf(e.within) + cellsOf(e.node)
			is Expr.Captures -> cellsOf(e.node) + cellsOf(e.pointer)
			is Expr.FocusOrigin -> cellsOf(e.overlay)
			is Expr.IsElement -> cellsOf(e.value)
			is Expr.Shown -> emptyList()
			is Expr.ById -> cellsOf(e.value)
			is Expr.Drawn -> emptyList()
			is Expr.Script -> cellsOf(e.bindings)
		}

		fun cellsOf(bindings: Map<String, ScriptBinding>): List<String> = bindings.values.flatMap { b ->
			when (b) {
				is ScriptBinding.Cell -> listOf(b.cell)
				is ScriptBinding.Fields -> b.fields.values.toList()
				is ScriptBinding.Value -> cellsOf(b.value)
				is ScriptBinding.Device -> emptyList()
				is ScriptBinding.Callback -> emptyList()
				is ScriptBinding.Elements -> cellsOf(b.value)
				is ScriptBinding.Object -> cellsOf(b.members)
				is ScriptBinding.Shared -> cellsOf(b.members)
				is ScriptBinding.Method -> cellsOf(b.members)
				ScriptBinding.Url -> emptyList()
			}
		}

		private val SERVICES = setOf("timers", "fetch", "console", "crypto", "navigate", "device", "media", "screen", "socket")

		private fun scriptBindings(v: Json, what: String): Map<String, ScriptBinding> = v.obj(what).entries.associateTo(LinkedHashMap()) { (name, b) ->
			val bo = b.obj("$what.$name")
			name to when {
				bo.containsKey("cell") -> { bo.only(setOf("cell"), "$what.$name"); ScriptBinding.Cell(bo.field("cell", what).str("$what.$name.cell")) }
				bo.containsKey("fields") -> {
					bo.only(setOf("fields"), "$what.$name")
					ScriptBinding.Fields(bo.field("fields", what).obj("$what.$name.fields").entries.associateTo(LinkedHashMap()) { (f, c) -> f to c.str("$what.$name.fields.$f") })
				}
				bo.containsKey("value") -> { bo.only(setOf("value"), "$what.$name"); ScriptBinding.Value(expr(bo.field("value", what), "$what.$name.value")) }
				bo.containsKey("device") -> {
					bo.only(setOf("device", "object"), "$what.$name")
					ScriptBinding.Device(bo.field("device", what).str("$what.$name.device"), bo.field("object", what).str("$what.$name.object"))
				}
				bo.containsKey("callback") -> { bo.only(setOf("callback"), "$what.$name"); ScriptBinding.Callback(bo.field("callback", what).str("$what.$name.callback")) }
				bo.containsKey("url") -> {
					bo.only(setOf("url"), "$what.$name")
					if (bo["url"] != Json.Bool(true)) throw MarklessDecodeError("$what.$name.url must be true")
					ScriptBinding.Url
				}
				bo.containsKey("elements") -> { bo.only(setOf("elements"), "$what.$name"); ScriptBinding.Elements(expr(bo.field("elements", what), "$what.$name.elements")) }
				bo.containsKey("object") -> { bo.only(setOf("object"), "$what.$name"); ScriptBinding.Object(scriptBindings(bo.field("object", what), "$what.$name.object")) }
				bo.containsKey("shared") -> { bo.only(setOf("shared"), "$what.$name"); ScriptBinding.Shared(scriptBindings(bo.field("shared", what), "$what.$name.shared")) }
				bo.containsKey("method") -> {
					bo.only(setOf("method", "bindings"), "$what.$name")
					ScriptBinding.Method(bo.field("method", what).str("$what.$name.method"), scriptBindings(bo.field("bindings", what), "$what.$name.bindings"))
				}
				else -> throw MarklessDecodeError("$what.$name is an unknown script binding (fields ${bo.keys})")
			}
		}

		private val UNARY = setOf("!", "-", "+", "typeof")
		private val BINARY = setOf("+", "-", "*", "/", "%", "===", "!==", "<", "<=", ">", ">=")
		private val LOGICAL = setOf("&&", "||", "??")
		private val METHODS = setOf("filter", "map", "findIndex", "find", "some", "every", "includes", "indexOf", "join", "concat", "slice", "reverse", "toReversed", "toUpperCase", "toLowerCase", "trim")
		private val EVENT_FIELDS = setOf("value", "reason", "pressTarget", "target", "currentTarget", "relatedTarget", "button", "buttons", "clientX", "clientY", "pointerId", "pointerType", "isPrimary", "timeStamp", "key", "text", "detail", "animationName", "elapsedTime")
		private val BUILTINS = setOf("String", "Number", "Boolean", "Math.abs", "Math.floor", "Math.max", "Math.min", "Math.round", "encodeURIComponent", "Date.now", "Date.toISOString")

		private fun oneOf(o: Map<String, Json>, key: String, allowed: Set<String>, what: String): String {
			val v = o.field(key, what).str("$what.$key")
			if (v !in allowed) throw MarklessDecodeError("$what has unknown $key \"$v\"")
			return v
		}

		fun expr(v: Json, what: String): Expr {
			val o = v.obj(what)
			fun sub(k: String) = expr(o.field(k, what), "$what.$k")
			return when {
				o.containsKey("cell") -> { o.only(setOf("cell"), what); Expr.CellRef(o.field("cell", what).str("$what.cell")) }
				// A JSON literal cannot hold these; in memory they are numbers like any other.
				o.containsKey("nonFinite") -> {
					o.only(setOf("nonFinite"), what)
					Expr.Literal(JsValue.Num(when (val name = o.field("nonFinite", what).str("$what.nonFinite")) {
						"Infinity" -> Double.POSITIVE_INFINITY
						"-Infinity" -> Double.NEGATIVE_INFINITY
						"NaN" -> Double.NaN
						else -> throw MarklessDecodeError("$what.nonFinite: unknown \"$name\"")
					}))
				}
				o.containsKey("literal") -> { o.only(setOf("literal"), what); Expr.Literal(o.field("literal", what).let { if (it == Json.Null) JsValue.Null else scalar(it, "$what.literal") }) }
				o.containsKey("unary") -> { o.only(setOf("unary", "value"), what); Expr.Unary(oneOf(o, "unary", UNARY, what), sub("value")) }
				o.containsKey("binary") -> { o.only(setOf("binary", "left", "right"), what); Expr.Binary(oneOf(o, "binary", BINARY, what), sub("left"), sub("right")) }
				o.containsKey("logical") -> { o.only(setOf("logical", "left", "right"), what); Expr.Logical(oneOf(o, "logical", LOGICAL, what), sub("left"), sub("right")) }
				o.containsKey("if") -> { o.only(setOf("if", "whenTrue", "whenFalse"), what); Expr.If(sub("if"), sub("whenTrue"), sub("whenFalse")) }
				o.containsKey("template") -> {
					o.only(setOf("template"), what)
					Expr.Template(o.field("template", what).arr("$what.template").mapIndexed { n, p -> if (p is Json.Str) p.value else expr(p, "$what.template[$n]") })
				}
				o.containsKey("at") -> { o.only(setOf("at", "of"), what); Expr.At(sub("at"), sub("of")) }
				o.containsKey("member") -> {
					o.only(setOf("member", "property", "optional"), what)
					val optional = o["optional"]?.let { if (it != Json.Bool(true)) throw MarklessDecodeError("$what.optional must be true when present"); true } ?: false
					Expr.Member(sub("member"), o.field("property", what).str("$what.property"), optional)
				}
				o.containsKey("array") -> {
					o.only(setOf("array"), what)
					Expr.ArrayLit(o.field("array", what).arr("$what.array").mapIndexed { n, a ->
						val ao = a.obj("$what.array[$n]")
						ao.only(setOf("spread", "value"), "$what.array[$n]")
						val spread = ao.field("spread", what) as? Json.Bool ?: throw MarklessDecodeError("$what.array[$n].spread must be a boolean")
						spread.value to expr(ao.field("value", what), "$what.array[$n].value")
					})
				}
				o.containsKey("object") -> {
					o.only(setOf("object"), what)
					Expr.ObjectLit(o.field("object", what).arr("$what.object").mapIndexed { n, e ->
						val pair = e.arr("$what.object[$n]")
						if (pair.size != 2) throw MarklessDecodeError("$what.object[$n] is not a [key, value] pair")
						pair[0].str("$what.object[$n][0]") to expr(pair[1], "$what.object[$n][1]")
					})
				}
				o.containsKey("merge") -> {
					o.only(setOf("merge"), what)
					Expr.Merge(o.field("merge", what).arr("$what.merge").mapIndexed { n, e -> expr(e, "$what.merge[$n]") })
				}
				o.containsKey("method") -> {
					o.only(setOf("method", "target", "arguments"), what)
					Expr.Method(oneOf(o, "method", METHODS, what), sub("target"), o.field("arguments", what).arr("$what.arguments").mapIndexed { n, a -> expr(a, "$what.arguments[$n]") })
				}
				o.containsKey("lambda") -> { o.only(setOf("lambda", "body"), what); Expr.Lambda(o.field("lambda", what).arr("$what.lambda").map { it.str("$what.lambda[]") }, sub("body")) }
				o.containsKey("local") -> { o.only(setOf("local"), what); Expr.Local(o.field("local", what).str("$what.local")) }
				o.containsKey("item") -> { o.only(setOf("item"), what); Expr.Item(o.field("item", what).str("$what.item")) }
				o.containsKey("index") -> { o.only(setOf("index"), what); Expr.Index(o.field("index", what).str("$what.index")) }
				o.containsKey("call") -> {
					o.only(setOf("call", "arguments"), what)
					Expr.Call(oneOf(o, "call", BUILTINS, what), o.field("arguments", what).arr("$what.arguments").mapIndexed { n, a -> expr(a, "$what.arguments[$n]") })
				}
				o.containsKey("route") -> { o.only(setOf("route"), what); if (oneOf(o, "route", setOf("params", "url"), what) == "url") Expr.RouteUrl else Expr.RouteParams }
				o.containsKey("event") -> { o.only(setOf("event"), what); Expr.Event(oneOf(o, "event", EVENT_FIELDS, what)) }
				o.containsKey("focused") -> {
					o.only(setOf("focused"), what)
					if (o.field("focused", what) != Json.Bool(true)) throw MarklessDecodeError("$what.focused must be true")
					Expr.Focused
				}
				o.containsKey("contains") -> { o.only(setOf("contains", "node"), what); Expr.Contains(sub("contains"), sub("node")) }
				o.containsKey("captures") -> { o.only(setOf("captures", "pointer"), what); Expr.Captures(sub("captures"), sub("pointer")) }
				o.containsKey("focusOrigin") -> { o.only(setOf("focusOrigin"), what); Expr.FocusOrigin(sub("focusOrigin")) }
				o.containsKey("isElement") -> { o.only(setOf("isElement"), what); Expr.IsElement(sub("isElement")) }
				o.containsKey("shown") -> { o.only(setOf("shown"), what); Expr.Shown(o.field("shown", what).str("$what.shown")) }
				o.containsKey("byId") -> { o.only(setOf("byId"), what); Expr.ById(sub("byId")) }
				o.containsKey("drawn") -> { o.only(setOf("drawn"), what); Expr.Drawn(o.field("drawn", what).str("$what.drawn")) }
				o.containsKey("checked") -> { o.only(setOf("checked"), what); Expr.Checked(o.field("checked", what).str("$what.checked")) }
				o.containsKey("field") -> { o.only(setOf("field"), what); Expr.Field(o.field("field", what).str("$what.field")) }
				o.containsKey("formData") -> { o.only(setOf("formData"), what); Expr.FormData(o.field("formData", what).str("$what.formData")) }
				o.containsKey("script") -> { o.only(setOf("script", "bindings"), what); Expr.Script(o.field("script", what).str("$what.script"), scriptBindings(o.field("bindings", what), "$what.bindings")) }
				else -> throw MarklessDecodeError("$what is an unknown expression (fields ${o.keys})")
			}
		}

		private fun rowPlace(o: Map<String, Json>, what: String): String? = o["row"]?.str("$what.row")

		private fun armPlace(o: Map<String, Json>, what: String): ArmPlace? = o["arm"]?.obj("$what.arm")?.let { a ->
			a.only(setOf("branch", "index"), "$what.arm")
			ArmPlace(a.field("branch", what).str("$what.arm.branch"), integer(a.field("index", what).num("$what.arm.index"), "$what.arm.index").toInt())
		}

		private fun scalar(v: Json, what: String): JsValue = when (v) {
			is Json.Num -> JsValue.Num(v.value)
			is Json.Str -> JsValue.Str(v.value)
			is Json.Bool -> JsValue.Bool(v.value)
			else -> throw MarklessDecodeError("$what must be a number, string or boolean")
		}

		private fun integer(v: Double, what: String): Double {
			if (v != Math.floor(v) || v.isInfinite()) throw MarklessDecodeError("$what is $v; native-view/0 carries integers only")
			return v
		}

		private fun cell(v: Json, what: String): Cell {
			val o = v.obj(what)
			o.only(setOf("id", "name", "initial", "nonFinite", "storage", "styled", "domain", "device", "task", "object", "row", "clock", "async", "first", "rebuiltBy", "seed", "arm", "unset", "follows", "app"), what)
			// The style export carries each state's domain; the payload's copy is Dragon's input, checked here and not kept.
			o["domain"]?.arr("$what.domain")?.forEach { it.str("$what.domain[]") }
			val unset = o["unset"]?.let { if (it != Json.Bool(true)) throw MarklessDecodeError("$what.unset must be true when present"); true } ?: false
			val clock = o["clock"]?.let { if (it != Json.Bool(true)) throw MarklessDecodeError("$what.clock must be true when present"); true } ?: false
			val styled = o["styled"]?.let { if (it != Json.Bool(true)) throw MarklessDecodeError("$what.styled must be true when present"); true } ?: false
			val storage = o["storage"]?.obj("$what.storage")?.let { it.only(setOf("key"), "$what.storage"); it.field("key", what).str("$what.storage.key") }
			val task = o["task"]?.obj("$what.task")?.let { t ->
				t.only(setOf("call", "arguments"), "$what.task")
				Task(t.field("call", what).str("$what.task.call"), t.field("arguments", what).arr("$what.task.arguments").mapIndexed { n, a -> expr(a, "$what.task.arguments[$n]") })
			}
			val async = o["async"]?.obj("$what.async")?.let { a ->
				a.only(setOf("script", "bindings", "boundaries"), "$what.async")
				AsyncValue(a.field("script", what).str("$what.async.script"), scriptBindings(a.field("bindings", what), "$what.async.bindings"), a.field("boundaries", what).arr("$what.async.boundaries").map { it.str("$what.async.boundaries[]") })
			}
			return Cell(o.field("id", what).str("$what.id"), o.field("name", what).str("$what.name"), nonFiniteJoin(o.field("initial", what), o["nonFinite"]), storage, styled, o["device"]?.str("$what.device"), task, o["object"]?.str("$what.object"), o["row"]?.str("$what.row"), clock, first = o["first"]?.let { expr(it, "$what.first") }, rebuiltBy = o["rebuiltBy"]?.arr("$what.rebuiltBy")?.mapIndexed { n, e -> expr(e, "$what.rebuiltBy[$n]") }, async = async, seed = o["seed"]?.let { expr(it, "$what.seed") }, arm = armPlace(o, what), unset = unset, follows = o["follows"]?.let { expr(it, "$what.follows") }, app = o["app"]?.let { if (it != Json.Bool(true)) throw MarklessDecodeError("$what.app must be true") else true } ?: false)
		}

		private fun defaultStyle(v: Json, what: String): DefaultStyle {
			val o = v.obj(what)
			o.only(setOf("flow", "bold", "italic", "monospace", "size", "line", "shift", "highlight", "quotes", "preformatted", "indent", "rule", "marker", "disclosure", "center", "table"), what)
			fun flag(name: String): Boolean = o[name]?.let { if (it != Json.Bool(true)) throw MarklessDecodeError("$what.$name must be true when present"); true } ?: false
			fun word(name: String, allowed: Set<String>): String? = o[name]?.let { oneOf(o, name, allowed, what) }
			return DefaultStyle(
				flow = word("flow", setOf("inline", "break")),
				bold = flag("bold"), italic = flag("italic"), monospace = flag("monospace"),
				size = o["size"]?.num("$what.size") ?: 1.0,
				line = word("line", setOf("underline", "line-through")),
				shift = word("shift", setOf("sub", "super")),
				highlight = flag("highlight"), quotes = flag("quotes"), preformatted = flag("preformatted"),
				indent = o["indent"]?.num("$what.indent") ?: 0.0,
				rule = flag("rule"),
				marker = word("marker", setOf("disc", "decimal")),
				disclosure = flag("disclosure"),
				center = flag("center"),
				table = word("table", setOf("table", "row", "cell")),
			)
		}

		private fun rgba(v: Json, what: String): Rgba {
			val o = v.obj(what)
			o.only(setOf("r", "g", "b", "alpha"), what)
			fun channel(name: String): Int {
				val n = o.field(name, what).num("$what.$name")
				if (n < 0 || n > 255 || n != Math.floor(n)) throw MarklessDecodeError("$what.$name is $n; a channel is an integer 0-255")
				return n.toInt()
			}
			return Rgba(channel("r"), channel("g"), channel("b"), channel("alpha"))
		}

		private fun paint(v: Json, what: String, gradients: Boolean = false): ShapePaint? = when (v) {
			Json.Null -> null
			is Json.Str -> if (v.value == "currentColor") ShapePaint.Current else throw MarklessDecodeError("$what must be a colour, \"currentColor\" or null")
			else -> {
				val o = v.obj(what)
				if (gradients && ("linear" in o || "radial" in o)) {
					o.only(setOf("linear", "radial", "stops", "transform"), what)
					fun numbers(name: String, count: Int) = o[name]?.arr("$what.$name")?.map { it.num("$what.$name[]") }?.also {
						if (it.size != count) throw MarklessDecodeError("$what.$name must hold $count numbers")
					}
					val linear = numbers("linear", 4)
					val radial = numbers("radial", 6)
					if ((linear == null) == (radial == null)) throw MarklessDecodeError("$what is a linear or a radial gradient")
					val stops = o.field("stops", what).arr("$what.stops").mapIndexed { n, sv ->
						val so = sv.obj("$what.stops[$n]")
						so.only(setOf("offset", "color"), "$what.stops[$n]")
						so.field("offset", "$what.stops[$n]").num("$what.stops[$n].offset") to rgba(so.field("color", "$what.stops[$n]"), "$what.stops[$n].color")
					}
					val offsets = stops.map { it.first }
					if (stops.size < 2 || offsets.first() != 0.0 || offsets.last() != 1.0 || offsets.zipWithNext().any { (a, b) -> a > b })
						throw MarklessDecodeError("$what.stops must run in order from 0 to 1")
					ShapePaint.Gradient(linear, radial, offsets, stops.map { it.second }, numbers("transform", 6))
				} else ShapePaint.Color(rgba(v, what))
			}
		}

		private fun live(v: Json, what: String): Live {
			val o = v.obj(what)
			o.only(setOf("politeness", "atomic"), what)
			val politeness = o.field("politeness", what).str("$what.politeness")
			if (politeness != "polite" && politeness != "assertive") throw MarklessDecodeError("$what.politeness: unknown politeness \"$politeness\"")
			val atomic = o.field("atomic", what) as? Json.Bool ?: throw MarklessDecodeError("$what.atomic must be a boolean")
			return Live(politeness == "assertive", atomic.value)
		}

		private fun liveFollows(v: Json, what: String): LiveFollows {
			val o = v.obj(what)
			o.only(setOf("politeness", "atomic"), what)
			return LiveFollows(expr(o.field("politeness", what), "$what.politeness"), expr(o.field("atomic", what), "$what.atomic"))
		}

		/** A drawing; also how an SVG file's image travels in the app's image manifest. */
		fun drawing(v: Json, what: String): Drawing {
			val o = v.obj(what)
			o.only(setOf("viewBox", "width", "height", "shapes", "em", "label", "aspect"), what)
			val em = o["em"]?.let { if (it != Json.Bool(true)) throw MarklessDecodeError("$what.em must be true when present"); true } ?: false
			val viewBox = o.field("viewBox", what).let { if (it == Json.Null) null else it.arr("$what.viewBox").map { n -> n.num("$what.viewBox[]") } }
			if (viewBox != null && viewBox.size != 4) throw MarklessDecodeError("$what.viewBox must hold four numbers")
			val shapes = o.field("shapes", what).arr("$what.shapes").mapIndexed { n, sv -> shape(sv, "$what.shapes[$n]") }
			val aspect = o["aspect"]?.let { av ->
				if (av is Json.Str) { if (av.value != "none") throw MarklessDecodeError("$what.aspect must be none or an alignment"); Aspect.None }
				else {
					val ao = av.obj("$what.aspect")
					ao.only(setOf("x", "y", "slice"), "$what.aspect")
					val axes = setOf("min", "mid", "max")
					Aspect.Align(oneOf(ao, "x", axes, "$what.aspect"), oneOf(ao, "y", axes, "$what.aspect"), ao["slice"]?.let { it == Json.Bool(true) } ?: false)
				}
			}
			return Drawing(viewBox, o["width"]?.num("$what.width"), o["height"]?.num("$what.height"), shapes, em, o["label"]?.str("$what.label"), aspect)
		}

		private fun styleWhen(v: Json, what: String, caseIds: Set<String>?): StyleWhen {
			val o = v.obj(what)
			o.only(setOf("case", "value"), what)
			val case = o.field("case", what).str("$what.case")
			if (caseIds != null && case !in caseIds) throw MarklessDecodeError("$what names unknown style case \"$case\"")
			val value = o.field("value", what)
			if (value !is Json.Bool) throw MarklessDecodeError("$what.value is not a boolean")
			return StyleWhen(case, value.value)
		}

		private fun stylePieces(v: Json, what: String): List<StylePiece> = v.arr(what).mapIndexed { n, p ->
			if (p is Json.Str) StylePiece.Text(p.value) else {
				val o = p.obj("$what[$n]")
				o.only(setOf("slot"), "$what[$n]")
				StylePiece.Hole(o.field("slot", "$what[$n]").str("$what[$n].slot"))
			}
		}

		private fun shape(sv: Json, w: String): Shape {
			val so = sv.obj(w)
			so.only(setOf("path", "fill", "fillRule", "stroke", "width", "cap", "join", "miterLimit", "transform", "text", "clip", "clipRule", "blur", "dash", "dashOffset"), w)
			val path = so.field("path", w).arr("$w.path").map { it.num("$w.path[]") }
			val transform = so["transform"]?.arr("$w.transform")?.map { it.num("$w.transform[]") }
			if (transform != null && transform.size != 6) throw MarklessDecodeError("$w.transform must hold six numbers")
			return Shape(
				path, paint(so.field("fill", w), "$w.fill", gradients = true), oneOf(so, "fillRule", setOf("nonzero", "evenodd"), w) == "evenodd",
				paint(so.field("stroke", w), "$w.stroke", gradients = true), so.field("width", w).num("$w.width"),
				oneOf(so, "cap", setOf("butt", "round", "square"), w), oneOf(so, "join", setOf("miter", "round", "bevel"), w),
				so.field("miterLimit", w).num("$w.miterLimit"), transform,
				so["text"]?.let { tv ->
					val t = tv.obj("$w.text")
					t.only(setOf("anchor", "baseline", "runs"), "$w.text")
					DrawingText(
						oneOf(t, "anchor", setOf("start", "middle", "end"), "$w.text"),
						oneOf(t, "baseline", setOf("alphabetic", "middle", "central", "hanging", "text-top", "text-bottom", "ideographic"), "$w.text"),
						t.field("runs", "$w.text").arr("$w.text.runs").mapIndexed { r, rv ->
							val rw = "$w.text.runs[$r]"
							val ro = rv.obj(rw)
							ro.only(setOf("text", "x", "y", "dx", "dy", "size", "weight", "family", "letterSpacing", "fill"), rw)
							TextRun(
								ro.field("text", rw).str("$rw.text"), ro["x"]?.num("$rw.x"), ro["y"]?.num("$rw.y"), ro["dx"]?.num("$rw.dx"), ro["dy"]?.num("$rw.dy"),
								ro.field("size", rw).num("$rw.size"), ro.field("weight", rw).num("$rw.weight"),
								ro["family"]?.let { oneOf(ro, "family", setOf("serif", "sans-serif", "monospace"), rw) },
								ro.field("letterSpacing", rw).num("$rw.letterSpacing"), paint(ro.field("fill", rw), "$rw.fill"),
							)
						},
					)
				},
				so["clip"]?.arr("$w.clip")?.map { c -> c.arr("$w.clip[]").map { it.num("$w.clip[][]") } } ?: emptyList(),
				so["blur"]?.let { b ->
					val bo = b.obj("$w.blur")
					bo.only(setOf("deviation", "region"), "$w.blur")
					Shape.Blur(bo.field("deviation", "$w.blur").num("$w.blur.deviation"), bo.field("region", "$w.blur").arr("$w.blur.region").map { it.num("$w.blur.region[]") })
				},
				so["clipRule"]?.arr("$w.clipRule")?.map {
					when (val rule = it.str("$w.clipRule[]")) { "evenodd" -> true; "nonzero" -> false; else -> throw MarklessDecodeError("$w has unknown clipRule \"$rule\"") }
				} ?: emptyList(),
				so["dash"]?.arr("$w.dash")?.map { it.num("$w.dash[]") }?.also { dash ->
					if (dash.isEmpty() || dash.size % 2 != 0 || dash.any { it < 0 }) throw MarklessDecodeError("$w.dash must hold an even count of lengths")
				},
				so["dashOffset"]?.num("$w.dashOffset") ?: 0.0,
			).also { if (it.clipEvenOdd.isNotEmpty() && it.clipEvenOdd.size != it.clip.size) throw MarklessDecodeError("$w.clipRule must hold a rule for each clip") }
		}

		private fun node(v: Json, what: String): Node {
			val o = v.obj(what)
			val id = o.field("id", what).str("$what.id")
			return when (val kind = o.field("kind", what).str("$what.kind")) {
				"element" -> {
					o.only(setOf("kind", "id", "element", "parent", "attributes", "bindings", "arm", "row", "object", "defaultStyle", "drawing", "live", "liveFollows", "style", "styleWhen", "shape"), what)
					val parent = o.field("parent", what)
					val attributes = o["attributes"]?.obj("$what.attributes")?.mapValues { (k, v) -> v.str("$what.attributes.$k") } ?: emptyMap()
					val bindings = o["bindings"]?.arr("$what.bindings")?.mapIndexed { n, b ->
						val bo = b.obj("$what.bindings[$n]")
						val value = expr(bo.field("value", what), "$what.bindings[$n].value")
						if (bo.containsKey("property")) {
							bo.only(setOf("property", "value"), "$what.bindings[$n]")
							Binding(oneOf(bo, "property", setOf("value", "checked", "indeterminate", "selected"), "$what.bindings[$n]"), value, property = true)
						} else {
							bo.only(setOf("attribute", "value"), "$what.bindings[$n]")
							Binding(bo.field("attribute", what).str("$what.bindings[$n].attribute"), value)
						}
					} ?: emptyList()
					Node.Element(id, o.field("element", what).str("$what.element"), if (parent == Json.Null) null else parent.str("$what.parent"), attributes, bindings, armPlace(o, what), rowPlace(o, what), o["object"]?.str("$what.object"), o["defaultStyle"]?.let { defaultStyle(it, "$what.defaultStyle") }, o["drawing"]?.let { drawing(it, "$what.drawing") }, o["live"]?.let { live(it, "$what.live") }, o["liveFollows"]?.let { liveFollows(it, "$what.liveFollows") }, o["style"]?.let { stylePieces(it, "$what.style") }, o["styleWhen"]?.let { styleWhen(it, "$what.styleWhen", null) }, o["shape"]?.let { shape(it, "$what.shape") })
				}
				"text" -> {
					o.only(setOf("kind", "id", "parent", "parts", "arm", "row"), what)
					val parts = o.field("parts", what).arr("$what.parts").mapIndexed { n, p -> part(p, "$what.parts[$n]") }
					val parent = o.field("parent", what)
					Node.Text(id, if (parent == Json.Null) null else parent.str("$what.parent"), parts, armPlace(o, what), rowPlace(o, what))
				}
				"branch" -> {
					o.only(setOf("kind", "id", "parent", "test", "tests", "arms", "arm", "row"), what)
					val parent = o.field("parent", what)
					val arms = integer(o.field("arms", what).num("$what.arms"), "$what.arms").toInt()
					if (o.containsKey("test") == o.containsKey("tests")) throw MarklessDecodeError("$what has ${if (o.containsKey("test")) "both test and tests" else "neither test nor tests"}")
					val test = o["test"]?.let { expr(it, "$what.test") }
					val tests = o["tests"]?.arr("$what.tests")?.mapIndexed { n, t -> if (t == Json.Null) null else expr(t, "$what.tests[$n]") }
					if (test != null && arms != 1 && arms != 2) throw MarklessDecodeError("$what has $arms arms; an @if has 1 or 2")
					if (tests != null && (tests.size != arms || arms < 1)) throw MarklessDecodeError("$what has ${tests.size} tests for $arms arms")
					Node.Branch(id, if (parent == Json.Null) null else parent.str("$what.parent"), test, arms, armPlace(o, what), rowPlace(o, what), tests)
				}
				"repeat" -> {
					o.only(setOf("kind", "id", "parent", "list", "key", "byIndex", "keyParts", "itemValues", "arm", "row"), what)
					val parent = o.field("parent", what)
					val key = o.field("key", what).arr("$what.key").map { it.str("$what.key[]") }
					val byIndex = o["byIndex"]?.let { (it as? Json.Bool)?.value ?: throw MarklessDecodeError("$what.byIndex must be a boolean") } ?: false
					if (byIndex && key.isNotEmpty()) throw MarklessDecodeError("$what is keyed by its index and has a key path")
					// Each key part is fixed text (a String) or a path on the item (a List<String>).
					val keyParts = o["keyParts"]?.arr("$what.keyParts")?.map { p -> if (p is Json.Str) p.value else p.arr("$what.keyParts[]").map { it.str("$what.keyParts[][]") } }
					val itemValues = o["itemValues"]?.let { values ->
						(values as? Json.Obj ?: throw MarklessDecodeError("$what.itemValues must be an object")).fields.mapValues { (path, list) ->
							list.arr("$what.itemValues.$path").map { if (it == Json.Null) JsValue.Null else scalar(it, "$what.itemValues.$path[]") }
						}
					}
					Node.Repeat(id, if (parent == Json.Null) null else parent.str("$what.parent"), expr(o.field("list", what), "$what.list"), if (byIndex) null else key, armPlace(o, what), rowPlace(o, what), keyParts, itemValues)
				}
				"sheet" -> {
					o.only(setOf("kind", "id", "parent", "open", "snapPoints", "dismissible", "modal", "arm"), what)
					val snapPoints = o.field("snapPoints", what).arr("$what.snapPoints").map { it.num("$what.snapPoints[]") }
					val one = snapPoints.size == 1 && snapPoints[0] > 0 && snapPoints[0] <= 1
					val two = snapPoints.size == 2 && snapPoints[0] > 0 && snapPoints[0] < 1 && snapPoints[1] == 1.0
					if (!one && !two) throw MarklessDecodeError("$what has snapPoints $snapPoints; a sheet rests at [x] with 0 < x <= 1 or [x, 1] with 0 < x < 1")
					fun flag(k: String) = (o.field(k, what) as? Json.Bool ?: throw MarklessDecodeError("$what.$k must be a boolean")).value
					Node.Sheet(id, o.field("parent", what).str("$what.parent"), expr(o.field("open", what), "$what.open"), snapPoints, flag("dismissible"), flag("modal"), armPlace(o, what))
				}
				else -> throw MarklessDecodeError("$what has unknown node kind \"$kind\"")
			}
		}

		private fun part(v: Json, what: String): TextPart {
			val o = v.obj(what)
			return when {
				o.containsKey("text") -> { o.only(setOf("text"), what); TextPart.Literal(o.field("text", what).str("$what.text")) }
				o.containsKey("cell") -> { o.only(setOf("cell"), what); TextPart.Value(Expr.CellRef(o.field("cell", what).str("$what.cell"))) }
				o.containsKey("expr") -> { o.only(setOf("expr"), what); TextPart.Value(expr(o.field("expr", what), "$what.expr")) }
				else -> throw MarklessDecodeError("$what is neither a text, cell nor expr part")
			}
		}

		private fun event(v: Json, what: String): Event {
			val o = v.obj(what)
			o.only(setOf("host", "event", "handler"), what)
			val name = o.field("event", what).str("$what.event")
			val event = EventName.entries.firstOrNull { it.wire == name } ?: throw MarklessDecodeError("$what has unknown event \"$name\"")
			return Event(o.field("host", what).str("$what.host"), event, o.field("handler", what).str("$what.handler"))
		}

		private fun flag(o: Map<String, Json>, key: String, what: String): Boolean =
			o[key]?.let { if (it != Json.Bool(true)) throw MarklessDecodeError("$what.$key must be true when present"); true } ?: false

		private fun form(v: Json, what: String): Form {
			val o = v.obj(what)
			o.only(setOf("node", "fields", "submitters", "noValidate", "authoredAriaDisabled", "opens"), what)
			val fields = o.field("fields", what).arr("$what.fields").mapIndexed { n, f ->
				val fo = f.obj("$what.fields[$n]")
				fo.only(setOf("node", "kind"), "$what.fields[$n]")
				val kind = oneOf(fo, "kind", FieldKind.entries.mapTo(HashSet()) { it.wire }, "$what.fields[$n]")
				Field(fo.field("node", what).str("$what.fields[$n].node"), FieldKind.entries.first { it.wire == kind })
			}
			val submitters = o.field("submitters", what).arr("$what.submitters").map { it.str("$what.submitters[]") }
			return Form(o.field("node", what).str("$what.node"), fields, submitters, flag(o, "noValidate", what), flag(o, "authoredAriaDisabled", what), o["opens"]?.str("$what.opens"))
		}

		private fun handler(v: Json, what: String, cells: Set<String>): Handler {
			val o = v.obj(what)
			o.only(setOf("id", "ops"), what)
			val ops = o.field("ops", what).arr("$what.ops").mapIndexed { n, op -> op(op, "$what.ops[$n]", cells) }
			return Handler(o.field("id", what).str("$what.id"), ops)
		}

		private fun op(v: Json, what: String, cells: Set<String>): Op {
			val o = v.obj(what)
			val name = o.field("op", what).str("$what.op")
			if (name == "navigate") {
				o.only(setOf("op", "route", "params", "search", "replace"), what)
				val params = o.field("params", what).obj("$what.params").entries.associateTo(LinkedHashMap()) { (k, v) ->
					k to if (v is Json.Str) Expr.Literal(JsValue.Str(v.value)) else expr(v, "$what.params.$k")
				}
				for (e in params.values) for (c in cellsOf(e)) if (c !in cells) throw MarklessDecodeError("$what reads unknown cell \"$c\"")
				val replace = o["replace"]?.let { if (it != Json.Bool(true)) throw MarklessDecodeError("$what.replace must be true when present"); true } ?: false
				return Op.Navigate(o.field("route", what).str("$what.route"), params, replace, o["search"]?.str("$what.search") ?: "")
			}
			if (name == "call") {
				o.only(setOf("op", "call", "arguments", "result", "object", "after"), what)
				val args = o.field("arguments", what).arr("$what.arguments").mapIndexed { n, a -> expr(a, "$what.arguments[$n]") }
				for (c in args.flatMap(::cellsOf)) if (c !in cells) throw MarklessDecodeError("$what reads unknown cell \"$c\"")
				val result = o["result"]?.str("$what.result")
				if (result != null && result !in cells) throw MarklessDecodeError("$what settles unknown cell \"$result\"")
				val after = o["after"]?.obj("$what.after")?.let { t ->
					t.only(setOf("id", "as", "ops", "catch"), "$what.after")
					val catch = t["catch"]?.str("$what.after.catch")
					if (catch != null && catch !in cells) throw MarklessDecodeError("$what.after catches into unknown cell \"$catch\"")
					Continuation(t.field("id", what).str("$what.after.id"), t.field("as", what).str("$what.after.as"), t.field("ops", what).arr("$what.after.ops").mapIndexed { n, inner -> op(inner, "$what.after.ops[$n]", cells) }, catch)
				}
				return Op.Call(o.field("call", what).str("$what.call"), args, result, o["object"]?.str("$what.object"), after)
			}
			if (name == "dialog") {
				o.only(setOf("op", "node", "method"), what)
				val method = o.field("method", what).str("$what.method")
				if (method != "showModal" && method != "close") throw MarklessDecodeError("$what has unknown dialog method \"$method\"")
				return Op.Dialog(o.field("node", what).str("$what.node"), method == "showModal")
			}
			if (name == "preventDefault") {
				o.only(setOf("op"), what)
				return Op.PreventDefault
			}
			if (name == "stopPropagation") {
				o.only(setOf("op"), what)
				return Op.StopPropagation
			}
			if (name == "fieldText") {
				o.only(setOf("op", "node", "value"), what)
				val raw = o.field("node", what)
				val node = if (raw is Json.Str) Expr.Literal(JsValue.Str(raw.value)) else expr(raw, "$what.node")
				val value = expr(o.field("value", what), "$what.value")
				for (c in cellsOf(node) + cellsOf(value)) if (c !in cells) throw MarklessDecodeError("$what reads unknown cell \"$c\"")
				return Op.FieldText(node, value)
			}
			if (name == "command") {
				o.only(setOf("op", "node", "command", "preventScroll"), what)
				val command = o.field("command", what).str("$what.command")
				if (command != "focus" && command != "scrollIntoView" && command != "select") throw MarklessDecodeError("$what has unknown command \"$command\"")
				val preventScroll = if (o.containsKey("preventScroll")) ((o.field("preventScroll", what) as? Json.Bool ?: throw MarklessDecodeError("$what.preventScroll must be a boolean")).value) else false
				val raw = o.field("node", what)
				val node = if (raw is Json.Str) Expr.Literal(JsValue.Str(raw.value)) else expr(raw, "$what.node")
				for (c in cellsOf(node)) if (c !in cells) throw MarklessDecodeError("$what reads unknown cell \"$c\"")
				return Op.Command(node, command, preventScroll)
			}
			if (name == "capture") {
				o.only(setOf("op", "node", "pointer", "release"), what)
				val raw = o.field("node", what)
				val node = if (raw is Json.Str) Expr.Literal(JsValue.Str(raw.value)) else expr(raw, "$what.node")
				val pointer = expr(o.field("pointer", what), "$what.pointer")
				for (c in cellsOf(node) + cellsOf(pointer)) if (c !in cells) throw MarklessDecodeError("$what reads unknown cell \"$c\"")
				return Op.Capture(node, pointer, flag(o, "release", what))
			}
			if (name == "if") {
				o.only(setOf("op", "test", "whenTrue", "whenFalse"), what)
				val test = expr(o.field("test", what), "$what.test")
				for (c in cellsOf(test)) if (c !in cells) throw MarklessDecodeError("$what reads unknown cell \"$c\"")
				val then = o.field("whenTrue", what).arr("$what.whenTrue").mapIndexed { n, inner -> op(inner, "$what.whenTrue[$n]", cells) }
				val otherwise = o.field("whenFalse", what).arr("$what.whenFalse").mapIndexed { n, inner -> op(inner, "$what.whenFalse[$n]", cells) }
				return Op.If(test, then, otherwise)
			}
			if (name == "submit") {
				o.only(setOf("op", "form", "submitter"), what)
				val submitter = o.field("submitter", what)
				return Op.Submit(o.field("form", what).str("$what.form"), if (submitter == Json.Null) null else submitter.str("$what.submitter"))
			}
			if (name == "tick") {
				o.only(setOf("op", "node"), what)
				return Op.Tick(o.field("node", what).str("$what.node"))
			}
			if (name == "after") {
				o.only(setOf("op", "ms", "capture", "ops"), what)
				val ms = expr(o.field("ms", what), "$what.ms")
				val capture = o.field("capture", what).arr("$what.capture").mapIndexed { n, c ->
					val pair = c.arr("$what.capture[$n]")
					if (pair.size != 2) throw MarklessDecodeError("$what.capture[$n] is not a [name, value] pair")
					pair[0].str("$what.capture[$n][0]") to expr(pair[1], "$what.capture[$n][1]")
				}
				for (e in listOf(ms) + capture.map { it.second }) for (c in cellsOf(e)) if (c !in cells) throw MarklessDecodeError("$what reads unknown cell \"$c\"")
				val ops = o.field("ops", what).arr("$what.ops").mapIndexed { n, inner -> op(inner, "$what.ops[$n]", cells) }
				return Op.After(ms, capture, ops)
			}
			if (name == "script") {
				o.only(setOf("op", "fn", "type", "bindings", "catch"), what)
				val bindings = scriptBindings(o.field("bindings", what), "$what.bindings")
				for (c in cellsOf(bindings)) if (c !in cells) throw MarklessDecodeError("$what reads unknown cell \"$c\"")
				val catch = o["catch"]?.str("$what.catch")
				if (catch != null && catch !in cells) throw MarklessDecodeError("$what catches into unknown cell \"$catch\"")
				return Op.Script(o.field("fn", what).str("$what.fn"), o.field("type", what).str("$what.type"), bindings, catch)
			}
			if (name == "reset") {
				o.only(setOf("op", "cells", "catch"), what)
				val reset = o.field("cells", what).arr("$what.cells").mapIndexed { n, c -> c.str("$what.cells[$n]") }
				for (c in reset) if (c !in cells) throw MarklessDecodeError("$what resets unknown cell \"$c\"")
				val catch = o["catch"]?.str("$what.catch")
				if (catch != null && catch !in cells) throw MarklessDecodeError("$what clears unknown cell \"$catch\"")
				return Op.Reset(reset, catch)
			}
			if (name != "assign") throw MarklessDecodeError("$what has unknown op \"$name\"")
			o.only(setOf("op", "cell", "value"), what)
			val cell = o.field("cell", what).str("$what.cell")
			if (cell !in cells) throw MarklessDecodeError("$what writes unknown cell \"$cell\"")
			val value = expr(o.field("value", what), "$what.value")
			for (c in cellsOf(value)) if (c !in cells) throw MarklessDecodeError("$what reads unknown cell \"$c\"")
			return Op.Assign(cell, value)
		}
	}
}

const val NATIVE_APP_VERSION = "markless.native-app/0"

/** One route of an app and the page it shows. */
data class AppRoute(val route: Route, val page: Payload)

/** An app of several routes, in the router's match order: each screen of the stack is one of these pages. */
/** [navigationBar] is false when the app draws its own header: no action bar, as the web shows none. */
data class AppPayload(val routes: List<AppRoute>, val navigationBar: Boolean = true) {
	/** The first route [path] matches, in payload order, and its params. */
	fun match(path: String): Pair<AppRoute, Map<String, String>>? {
		for (r in routes) r.route.match(path)?.let { return r to it }
		return null
	}

	fun page(pattern: String): AppRoute = routes.firstOrNull { it.route.pattern == pattern } ?: throw MarklessDecodeError("no page for $pattern")

	/** Every leading part of [path] that is itself a route, shortest first, ending with [path]. */
	fun backStack(path: String): List<String> {
		val segments = path.substringBefore('?').substringBefore('#').split('/').filter { it.isNotEmpty() }
		val stack = (0..segments.size).map { "/" + segments.take(it).joinToString("/") }.filter { match(it) != null }
		if (stack.lastOrNull() != "/" + segments.joinToString("/")) throw MarklessDecodeError("$path is not a route of this app")
		return stack
	}

	companion object {
		/** An app payload, or null when [bytes] is a single page payload. */
		fun decodeOrNull(bytes: ByteArray): AppPayload? = decodeOrNull(Json.parse(bytes))

		fun decodeOrNull(json: Json): AppPayload? {
			val root = json.obj("payload")
			val version = root.field("version", "payload").str("payload.version")
			if (version == NATIVE_VIEW_VERSION) return null
			if (version != NATIVE_APP_VERSION) throw MarklessDecodeError("unknown payload version \"$version\" (this host reads $NATIVE_VIEW_VERSION and $NATIVE_APP_VERSION)")
			root.only(setOf("version", "navigationBar", "routes"), "app")
			val navigationBar = root["navigationBar"]?.let { bar ->
				if (bar != Json.Bool(false)) throw MarklessDecodeError("app.navigationBar is only ever false; leave it out for an app with an action bar")
				false
			} ?: true
			val routes = root.field("routes", "app").arr("app.routes").mapIndexed { n, r ->
				val o = r.obj("app.routes[$n]")
				o.only(setOf("pattern", "params", "page"), "app.routes[$n]")
				val route = Route(o.field("pattern", "app.routes[$n]").str("app.routes[$n].pattern"), o.field("params", "app.routes[$n]").arr("app.routes[$n].params").map { it.str("app.routes[$n].params[]") })
				AppRoute(route, Payload.decode(o.field("page", "app.routes[$n]")))
			}
			if (routes.isEmpty()) throw MarklessDecodeError("an app payload has no routes")
			for (r in routes) for (h in r.page.handlers) for (op in h.ops) if (op is Op.Navigate && routes.none { it.route.pattern == op.route }) throw MarklessDecodeError("a link to ${op.route}, which is not a route of this app")
			return AppPayload(routes, navigationBar)
		}

		/** The path [pattern] names with [params], each param encoded as `encodeURIComponent` does. */
		fun path(pattern: String, params: Map<String, String>): String = "/" + pattern.split('/').filter { it.isNotEmpty() }.joinToString("/") { part ->
			if (part.startsWith("[") && part.endsWith("]")) encodeComponent(params[part.substring(1, part.length - 1)] ?: throw MarklessDecodeError("$pattern needs the param $part")) else part
		}

		private fun encodeComponent(value: String): String = buildString {
			for (b in value.toByteArray(Charsets.UTF_8)) {
				val c = b.toInt() and 0xff
				if (c.toChar().isLetterOrDigit() && c < 0x80 || c.toChar() in "-_.!~*'()") append(c.toChar()) else append("%" + "%02X".format(c))
			}
		}
	}
}

/** Each node inside a `<select>`: its options and their text, which show only in the select's picker. */
val Payload.pickerContent: Set<String>
	get() {
		val selects = HashSet<String>()
		val inside = HashSet<String>()
		for (node in nodes) {
			if (node is Node.Element && node.element == "select") selects.add(node.id)
			val parent = node.parent ?: continue
			if (parent in selects || parent in inside) inside.add(node.id)
		}
		return inside
	}

/** A live region: an assertive one interrupts the screen reader; an atomic one is read whole. */
data class Live(val assertive: Boolean, val atomic: Boolean)

/** A live region's politeness ("polite", "assertive" or null) and atomicity as expressions over the attributes that follow state. */
data class LiveFollows(val politeness: Expr, val atomic: Expr)
