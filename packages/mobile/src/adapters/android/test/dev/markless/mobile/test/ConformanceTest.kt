package dev.markless.mobile.test

import dev.markless.mobile.core.AppPayload
import dev.markless.mobile.core.AppRuntime
import dev.markless.mobile.core.AttributeValue
import dev.markless.mobile.core.ElementBox
import dev.markless.mobile.core.EventName
import dev.markless.mobile.core.Js
import dev.markless.mobile.core.MemoryStore
import dev.markless.mobile.core.PickedFile
import dev.markless.mobile.core.JsValue
import dev.markless.mobile.core.CookieJar
import dev.markless.mobile.core.Json
import dev.markless.mobile.core.JsString
import dev.markless.mobile.core.MarklessDecodeError
import dev.markless.mobile.core.Node
import dev.markless.mobile.core.JournalEntry
import dev.markless.mobile.core.Payload
import dev.markless.mobile.core.ReaderSet
import dev.markless.mobile.core.Readers
import dev.markless.mobile.core.Runtime
import dev.markless.mobile.core.SocketEvent
import dev.markless.mobile.core.ScriptEngine
import dev.markless.mobile.core.ScriptHost
import dev.markless.mobile.core.TouchPoint
import dev.markless.mobile.core.arr
import dev.markless.mobile.core.text
import dev.markless.mobile.core.field
import dev.markless.mobile.core.num
import dev.markless.mobile.core.ScrollAlign
import dev.markless.mobile.core.ScrollAlignment
import dev.markless.mobile.core.ScrollBox
import dev.markless.mobile.core.ScrollRange
import dev.markless.mobile.core.ScrollRect
import dev.markless.mobile.core.scrollIntoView
import dev.markless.mobile.core.jsonString
import dev.markless.mobile.core.ConformanceEngine
import dev.markless.mobile.core.jsonValue
import dev.markless.mobile.core.num
import dev.markless.mobile.core.obj
import dev.markless.mobile.core.str
import dev.markless.mobile.core.text
import dev.markless.mobile.style.AppStyle
import dev.markless.mobile.style.BAND_KEY
import dev.markless.mobile.style.Edges
import dev.markless.mobile.style.LaidOutRow
import dev.markless.mobile.style.LayoutPlan
import dev.markless.mobile.style.PaddingBox
import dev.markless.mobile.style.PlanText
import dev.markless.mobile.style.paddingBox
import dev.markless.mobile.style.BandAtom
import dev.markless.mobile.style.BandComparison
import dev.markless.mobile.style.Bands
import dev.markless.mobile.style.OutlinePaint
import dev.markless.mobile.style.Rgba
import dev.markless.mobile.style.Frame
import dev.markless.mobile.style.Shadow
import dev.markless.mobile.style.ShadowPaint
import dev.markless.mobile.style.ShadowStretch
import dev.markless.mobile.style.CheckboxColors
import dev.markless.mobile.style.CheckboxMarks
import dev.markless.mobile.style.GlyphRun
import dev.markless.mobile.style.StyleExport
import dev.markless.mobile.style.RowInputs
import dev.markless.mobile.style.shownRows
import dev.markless.mobile.style.rowStates
import dev.markless.mobile.style.SystemFace
import dev.markless.mobile.style.TextLine
import dev.markless.mobile.style.StyleWrite
import dev.markless.mobile.style.StyledNode
import dev.markless.mobile.style.stackingParent
import dev.markless.mobile.style.checkFlattenedInline
import dev.markless.mobile.style.rowCopyOf
import dev.markless.mobile.style.SelectArrow
import dev.markless.mobile.style.TransformFunction
import dev.markless.mobile.style.TransformLength
import java.io.File
import kotlin.system.exitProcess

const val CONFORMANCE_VERSION = "markless.native-conformance/0"
const val APP_CONFORMANCE_VERSION = "markless.native-app-conformance/0"

private var failures = 0
private var passes = 0

private fun check(name: String, ok: Boolean, detail: () -> String) {
	if (ok) { passes++; println("pass $name") } else { failures++; println("FAIL $name: ${detail()}") }
}

fun canonical(j: Json): String = when (j) {
	is Json.Obj -> j.fields.entries.joinToString(",", "{", "}") { "${jsonString(it.key)}:${canonical(it.value)}" }
	is Json.Arr -> j.items.joinToString(",", "[", "]") { canonical(it) }
	is Json.Str -> jsonString(j.value)
	is Json.Num -> JsString.number(j.value)
	is Json.Bool -> j.value.toString()
	Json.Null -> "null"
}

/** The JVM has no Hermes: each source runs in one `vm` context of a long-lived `node`, as the reference engine runs it. */
class NodeEngine : ScriptEngine, AutoCloseable {
	private val process = ProcessBuilder("node", "-e", REPL).redirectError(ProcessBuilder.Redirect.INHERIT).start()
	private val input = process.outputStream.bufferedWriter(Charsets.UTF_8)
	private val output = process.inputStream.bufferedReader(Charsets.UTF_8)

	override fun evaluate(source: String): String {
		input.write(jsonString(source))
		input.newLine()
		input.flush()
		val reply = Json.parse(output.readLine() ?: throw IllegalStateException("node exited")).obj("node's reply")
		reply["error"]?.let { throw IllegalStateException(it.str("error")) }
		return field(reply, "ok", "node's reply").str("ok")
	}

	override fun close() {
		input.close()
		process.waitFor()
	}

	companion object {
		private const val REPL = "const vm = require('node:vm'); const context = vm.createContext({}, { microtaskMode: 'afterEvaluate' }); require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => { let reply; try { reply = { ok: String(vm.runInContext(JSON.parse(line), context)) }; } catch (error) { reply = { error: String(error) }; } process.stdout.write(JSON.stringify(reply) + '\\n'); });"
	}
}

/** One app's engine, started on first ask; `crypto` draws from all-zero seed bytes, as the vectors were written with. */
class TestScriptHost : ScriptHost, AutoCloseable {
	private var engine: NodeEngine? = null
	val started get() = engine != null

	override fun start(): ScriptEngine = engine ?: NodeEngine().also { engine = it }

	override fun seed() = "00".repeat(32)

	override fun close() {
		engine?.close()
	}
}

private fun field(o: Map<String, Json>, name: String, where: String): Json = o[name] ?: throw IllegalStateException("$where has no \"$name\"")

/** An action's touch fields, or null when it names none. */
private fun touchOf(action: Map<String, Json>): TouchPoint? {
	if (listOf("pointerId", "x", "y", "time").none { it in action }) return null
	fun n(name: String, default: Double) = action[name]?.num("action.$name") ?: default
	return TouchPoint(n("pointerId", 1.0), n("x", 0.0), n("y", 0.0), n("time", 0.0))
}

/** A vector's JSON with the engine text put back from conformance/engine, beside the vector. */
private fun vectorBytes(file: File): ByteArray =
	ConformanceEngine.put(file.readText()) { name -> File(File(file.parentFile, "engine"), name).readText() }.toByteArray()

/** One `markless.native-conformance/0` vector: the mounted texts must read `initial`, then each action's journal must match, byte for byte. */
private fun runVector(file: File) {
	val vector = Json.parse(vectorBytes(file)).obj(file.name)
	val version = field(vector, "version", file.name).str("version")
	if (version == APP_CONFORMANCE_VERSION) return runAppVector(file, vector)
	check("${file.name} version", version == CONFORMANCE_VERSION) { "vector version is $version, this test reads $CONFORMANCE_VERSION" }
	val payload = Payload.decode(field(vector, "payload", file.name))
	val params = vector["params"]?.obj("params")?.mapValues { (k, v) -> v.str("params.$k") } ?: emptyMap()
	val languages = vector["preferredLanguages"]?.arr("preferredLanguages")?.map { it.str("preferredLanguages[]") } ?: listOf("en")
	val now = (vector["now"] as? Json.Num)?.value
	TestScriptHost().use { host ->
		val runtime = if (now == null) Runtime(payload, params = params, preferredLanguages = languages, scriptHost = host) else Runtime(payload, params = params, preferredLanguages = languages, now = { now }, scriptHost = host)
		val layout = vector["layout"]?.obj("layout")?.mapValues { (id, box) ->
			val b = box.obj("layout.$id")
			fun number(key: String) = (b[key] as? Json.Num)?.value ?: throw IllegalStateException("layout.$id.$key is not a number")
			ElementBox(number("x"), number("y"), number("width"), number("height"), (b["direction"] as? Json.Str)?.value == "rtl")
		}
		if (layout != null) runtime.measure = { layout[it] }
		runVector(file, vector, runtime)
		if (payload.script == null) check("${file.name} starts no engine", !host.started) { "a payload without a script started the engine" }
	}
}

/** The counter with its count's reader left out journals nothing for a press, so the vectors above can catch a missing reader. */
private fun readerLeftOut(counter: File) {
	val payload = Payload.decode(field(Json.parse(vectorBytes(counter)).obj(counter.name), "payload", counter.name))
	val runtime = Runtime(payload.copy(readers = Readers(emptyMap(), ReaderSet())))
	runtime.dispatch("h2", EventName.Activate)
	check("counter.json with its reader left out journals no text", runtime.dispatch("h2", EventName.Activate).none { it is JournalEntry.Text }) { "a press still journalled the count's text" }
}

/** A row's slot behind a style case, turned on and off: reading only its readers journals what reading everything does, in order. */
private fun rowSlotCase(file: File) {
	val payload = Payload.decode(Json.parse(file.readBytes()))
	fun journals(p: Payload): List<List<JournalEntry>> = Runtime(p).let { runtime -> List(3) { runtime.dispatch("h0", EventName.Activate) } }
	val readersOnly = journals(payload)
	check("row-slot-case.json journals with readers what it does without", readersOnly == journals(payload.copy(readers = null))) { "readers $readersOnly" }
	check("row-slot-case.json journals each row's slot as the case turns on", readersOnly[0].any { it is JournalEntry.Slot && it.slot == "w@a" }) { "first press ${readersOnly[0]}" }
}

private fun runVector(file: File, vector: Map<String, Json>, runtime: Runtime) {
	val mounted = runtime.texts().joinToString(",", "[", "]") { (n, t) -> "[${jsonString(n)},${jsonString(t)}]" }
	val initial = canonical(field(vector, "initial", file.name))
	check("${file.name} initial", mounted == initial) { "expected $initial\n  actual   $mounted" }
	val attributes = runtime.attributes().joinToString(",", "[", "]") { (n, a, v) -> "[${jsonString(n)},${jsonString(a)},${v?.let(::jsonString) ?: "null"}]" }
	val initialAttributes = vector["initialAttributes"]?.let(::canonical) ?: "[]"
	check("${file.name} initialAttributes", attributes == initialAttributes) { "expected $initialAttributes\n  actual   $attributes" }
	val properties = runtime.properties().joinToString(",", "[", "]") { (n, a, v) -> "[${jsonString(n)},${jsonString(a)},${jsonString(v)}]" }
	val initialProperties = vector["initialProperties"]?.let(::canonical) ?: "[]"
	check("${file.name} initialProperties", properties == initialProperties) { "expected $initialProperties\n  actual   $properties" }
	val rows = runtime.rows().joinToString(",", "[", "]") { (n, keys) -> "[${jsonString(n)},${keys.joinToString(",", "[", "]", transform = ::jsonString)}]" }
	val initialRows = vector["initialRows"]?.let(::canonical) ?: "[]"
	check("${file.name} initialRows", rows == initialRows) { "expected $initialRows\n  actual   $rows" }
	val checks = runtime.checks().joinToString(",", "[", "]") { (n, c) -> "[${jsonString(n)},$c]" }
	val initialChecks = vector["initialChecks"]?.let(::canonical) ?: "[]"
	check("${file.name} initialChecks", checks == initialChecks) { "expected $initialChecks\n  actual   $checks" }
	val selections = runtime.selections().joinToString(",", "[", "]") { (n, s) -> "[${jsonString(n)},$s]" }
	val initialSelections = vector["initialSelections"]?.let(::canonical) ?: "[]"
	check("${file.name} initialSelections", selections == initialSelections) { "expected $initialSelections\n  actual   $selections" }
	val arms = runtime.arms().joinToString(",", "[", "]") { (n, i) -> "[${jsonString(n)},${i ?: "null"}]" }
	val initialArms = vector["initialArms"]?.let(::canonical) ?: "[]"
	check("${file.name} initialArms", arms == initialArms) { "expected $initialArms\n  actual   $arms" }
	val sheets = runtime.sheets().joinToString(",", "[", "]") { (n, open) -> "[${jsonString(n)},$open]" }
	val initialSheets = vector["initialSheets"]?.let(::canonical) ?: "[]"
	check("${file.name} initialSheets", sheets == initialSheets) { "expected $initialSheets\n  actual   $sheets" }
	val tasks = runtime.tasks().joinToString(",", "[", "]") { it.toJson() }
	val initialTasks = vector["tasks"]?.let(::canonical) ?: "[]"
	check("${file.name} tasks", tasks == initialTasks) { "expected $initialTasks\n  actual   $tasks" }
	val start = runtime.start().joinToString(",", "[", "]") { it.toJson() }
	val expectedStart = vector["start"]?.let(::canonical) ?: "[]"
	check("${file.name} start", start == expectedStart) { "expected $expectedStart\n  actual   $start" }
	for ((n, step) in field(vector, "steps", file.name).arr("steps").withIndex()) {
		val s = step.obj("steps[$n]")
		val action = field(s, "action", "steps[$n]").obj("action")
		val event = field(action, "event", "action").str("event")
		if (event == "resume") {
			val journal = runtime.resume(field(action, "continuation", "action").str("action.continuation"), JsValue.fromJson(field(action, "value", "action")))
			val expected = canonical(field(s, "journal", "steps[$n]"))
			val actual = journal.joinToString(",", "[", "]") { it.toJson() }
			check("${file.name} step $n", actual == expected) { "expected $expected\n  actual   $actual" }
			continue
		}
		if (event == "reject") {
			val error = field(action, "error", "action").obj("action.error")
			val journal = runtime.reject(field(action, "continuation", "action").str("action.continuation"), field(error, "name", "error").str("name"), field(error, "message", "error").str("message"))
			val expected = canonical(field(s, "journal", "steps[$n]"))
			val actual = journal.joinToString(",", "[", "]") { it.toJson() }
			check("${file.name} step $n", actual == expected) { "expected $expected\n  actual   $actual" }
			continue
		}
		if (event == "socket") {
			val events = field(action, "events", "action").arr("action.events").map { e ->
				val o = e.obj("action.events[]")
				val id = field(o, "id", "event").num("event.id").toInt()
				when (val type = field(o, "type", "event").str("event.type")) {
					"open" -> SocketEvent.Open(id, field(o, "protocol", "event").str("event.protocol"), field(o, "extensions", "event").str("event.extensions"))
					"message" -> SocketEvent.Message(id, field(o, "data", "event").str("event.data"))
					"error" -> SocketEvent.Error(id)
					"close" -> SocketEvent.Close(id, field(o, "code", "event").num("event.code").toInt(), field(o, "reason", "event").str("event.reason"), (field(o, "wasClean", "event") as Json.Bool).value)
					else -> throw IllegalStateException("socket event type $type")
				}
			}
			val journal = runtime.socket(events)
			val expected = canonical(field(s, "journal", "steps[$n]"))
			val actual = journal.joinToString(",", "[", "]") { it.toJson() }
			check("${file.name} step $n", actual == expected) { "expected $expected\n  actual   $actual" }
			continue
		}
		if (event == "response") {
			val id = field(action, "id", "action").num("action.id").toInt()
			val journal = runtime.response(id, JsValue.fromJson(field(action, "response", "action")))
			val expected = canonical(field(s, "journal", "steps[$n]"))
			val actual = journal.joinToString(",", "[", "]") { it.toJson() }
			check("${file.name} step $n", actual == expected) { "expected $expected\n  actual   $actual" }
			continue
		}
		if (event == "device" || event == "settle") {
			val cell = field(action, "cell", "action").str("action.cell")
			val error = action["error"]?.obj("action.error")
			val journal = when {
				event == "device" -> runtime.device(cell, JsValue.fromJson(field(action, "value", "action")))
				error != null -> runtime.settleError(cell, field(error, "name", "error").str("name"), field(error, "message", "error").str("message"))
				else -> runtime.settle(cell, JsValue.fromJson(field(action, "value", "action")))
			}
			val expected = canonical(field(s, "journal", "steps[$n]"))
			val actual = journal.joinToString(",", "[", "]") { it.toJson() }
			check("${file.name} step $n", actual == expected) { "expected $expected\n  actual   $actual" }
			continue
		}
		if (event == "timer") {
			val journal = runtime.timer(field(action, "timer", "action").str("timer"))
			val expected = canonical(field(s, "journal", "steps[$n]"))
			val actual = journal.joinToString(",", "[", "]") { it.toJson() }
			check("${file.name} step $n", actual == expected) { "expected $expected\n  actual   $actual" }
			continue
		}
		if (event == "pick") {
			val files = (field(action, "files", "action") as? Json.Arr ?: throw IllegalStateException("steps[$n] action.files is not an array")).items.map {
				val file = it.obj("action.files")
				PickedFile(field(file, "ref", "file").str("ref"), field(file, "name", "file").str("name"), (field(file, "size", "file") as Json.Num).value, field(file, "type", "file").str("type"), (field(file, "lastModified", "file") as Json.Num).value)
			}
			val actual = runtime.pick(field(action, "host", "action").str("host"), files).joinToString(",", "[", "]") { it.toJson() }
			val expected = canonical(field(s, "journal", "steps[$n]"))
			check("${file.name} step $n", actual == expected) { "expected $expected\n  actual   $actual" }
			continue
		}
		val name = EventName.entries.firstOrNull { it.wire == event } ?: throw IllegalStateException("steps[$n] has unknown event $event")
		val carried = when (name) {
			EventName.Keydown, EventName.Keyup -> "key"
			EventName.Paste -> "text"
			EventName.AnimationStart, EventName.AnimationIteration, EventName.AnimationEnd, EventName.AnimationCancel -> "animationName"
			else -> "value"
		}
		val elapsed = (action["elapsedTime"] as? Json.Num)?.value
		val value = action[carried]?.str("action.$carried")
		val reason = action["reason"]?.str("action.reason")
		val detail = (action["detail"] as? Json.Num)?.value?.toInt()
		val actual = runtime.dispatch(field(action, "host", "action").str("host"), name, if (name == EventName.Activate) null else value, reason, detail, touchOf(action), elapsed).joinToString(",", "[", "]") { it.toJson() }
		val expected = canonical(field(s, "journal", "steps[$n]"))
		check("${file.name} step $n", actual == expected) { "expected $expected\n  actual   $actual" }
	}
	if (runtime.payload.cells.any { it.async != null }) {
		val leave = runtime.leave().joinToString(",", "[", "]") { it.toJson() }
		val expectedLeave = vector["leave"]?.let(::canonical) ?: "[]"
		check("${file.name} leave", leave == expectedLeave) { "expected $expectedLeave\n  actual   $leave" }
	}
}

/** One `markless.native-app-conformance/0` vector: after opening and after each action, the stack's paths, the top screen's title and texts, and the journal. */
private fun runAppVector(file: File, vector: Map<String, Json>) {
	val app = AppPayload.decodeOrNull(field(vector, "app", file.name)) ?: throw IllegalStateException("${file.name}: app is a single page payload")
	TestScriptHost().use { runAppVector(file, vector, AppRuntime(app, field(vector, "open", file.name).str("open"), scriptHost = it)) }
}

private fun runAppVector(file: File, vector: Map<String, Json>, runtime: AppRuntime) {
	fun look(where: String, expected: Map<String, Json>) {
		val stack = runtime.screens.joinToString(",", "[", "]") { jsonString(it.path) }
		check("${file.name} $where stack", stack == canonical(field(expected, "stack", where))) { "expected ${canonical(field(expected, "stack", where))}\n  actual   $stack" }
		val top = runtime.screens.last().runtime
		val title = top.title()?.let(::jsonString) ?: "null"
		check("${file.name} $where title", title == canonical(field(expected, "title", where))) { "expected ${canonical(field(expected, "title", where))}\n  actual   $title" }
		val texts = top.texts().joinToString(",", "[", "]") { (n, t) -> "[${jsonString(n)},${jsonString(t)}]" }
		check("${file.name} $where texts", texts == canonical(field(expected, "texts", where))) { "expected ${canonical(field(expected, "texts", where))}\n  actual   $texts" }
	}
	val started = runtime.started.joinToString(",", "[", "]") { it.toJson() }
	val expectedStarted = vector["started"]?.let(::canonical) ?: "[]"
	check("${file.name} started", started == expectedStarted) { "expected $expectedStarted\n  actual   $started" }
	look("initial", field(vector, "initial", file.name).obj("initial"))
	for ((n, step) in field(vector, "steps", file.name).arr("steps").withIndex()) {
		val s = step.obj("steps[$n]")
		val action = field(s, "action", "steps[$n]").obj("action")
		val event = field(action, "event", "action").str("event")
		val journal = if (event == "back") runtime.back() else {
			val name = EventName.entries.firstOrNull { it.wire == event } ?: throw IllegalStateException("steps[$n] has unknown event $event")
			runtime.dispatch(field(action, "host", "action").str("host"), name, action["value"]?.str("action.value"), touchOf(action))
		}
		val actual = journal.joinToString(",", "[", "]") { it.toJson() }
		val expected = canonical(field(s, "journal", "steps[$n]"))
		check("${file.name} step $n journal", actual == expected) { "expected $expected\n  actual   $actual" }
		look("step $n", s)
	}
}

private fun numberFormatting() {
	val cases = listOf(
		1.0 to "1", 0.0 to "0", -0.0 to "0", -7.0 to "-7", 100.0 to "100", 1e21 to "1e+21", 1e20 to "100000000000000000000",
		Math.pow(2.0, 60.0) to "1152921504606847000", 9007199254740993.0 to "9007199254740992", 0.1 to "0.1", 1.5 to "1.5",
		1e-7 to "1e-7", 0.000001 to "0.000001", 123e-20 to "1.23e-18", 5e-324 to "5e-324", Double.MAX_VALUE to "1.7976931348623157e+308",
		Double.NaN to "NaN", Double.POSITIVE_INFINITY to "Infinity",
	)
	for ((v, want) in cases) check("String($v)", JsString.number(v) == want) { "got ${JsString.number(v)}, want $want" }
}

private fun refuses(name: String, json: String, fragment: String) {
	val err = try { Payload.decode(json.toByteArray()); null } catch (e: MarklessDecodeError) { e.message }
	check("refuses $name", err != null && err.contains(fragment)) { "error was: $err" }
}

/** An app that draws its own header says `navigationBar: false`, and only false: no action bar, as the web shows none. */
private fun appNavigationBar() {
	val page = """{"version":"markless.native-view/0","component":"C","route":{"pattern":"/","params":[]},"cells":[],"nodes":[{"kind":"element","id":"h0","element":"div","parent":null}],"events":[],"handlers":[]}"""
	fun app(field: String) = """{"version":"markless.native-app/0",$field"routes":[{"pattern":"/","params":[],"page":$page}]}"""
	check("an app keeps its action bar by default", AppPayload.decodeOrNull(Json.parse(app("")))?.navigationBar == true) { "" }
	check("navigationBar false drops the action bar", AppPayload.decodeOrNull(Json.parse(app("\"navigationBar\":false,")))?.navigationBar == false) { "" }
	val shown = runCatching { AppPayload.decodeOrNull(Json.parse(app("\"navigationBar\":true,"))) }
	check("navigationBar true is refused", shown.exceptionOrNull()?.message?.contains("only ever false") == true) { shown.toString() }
}

private fun decoderStrictness() {
	val ok = """{"version":"markless.native-view/0","component":"C","cells":[{"id":"c","name":"c","initial":0}],"nodes":[{"kind":"element","id":"h0","element":"div","parent":null},{"kind":"text","id":"h0:text0","parent":"h0","parts":[{"cell":"c"}]}],"events":[{"host":"h0","event":"activate","handler":"x"}],"handlers":[{"id":"x","ops":[{"op":"assign","cell":"c","value":{"literal":1}}]}]}"""
	check("decodes a minimal payload", runCatching { Payload.decode(ok.toByteArray()) }.isSuccess) { runCatching { Payload.decode(ok.toByteArray()) }.exceptionOrNull().toString() }
	refuses("an unknown version", ok.replace("native-view/0", "native-view/9"), "unknown payload version")
	refuses("an unknown node kind", ok.replace("\"kind\":\"text\"", "\"kind\":\"image\""), "unknown node kind \"image\"")
	refuses("an unknown op", ok.replace("\"op\":\"assign\"", "\"op\":\"multiply\""), "unknown op \"multiply\"")
	refuses("an unknown event", ok.replace("\"activate\"", "\"hover\""), "unknown event \"hover\"")
	refuses("an unknown field", ok.replace("\"component\":\"C\"", "\"component\":\"C\",\"extra\":1"), "unknown field \"extra\"")
	refuses("a parent that does not precede", ok.replace("\"parent\":\"h0\"", "\"parent\":\"h9\""), "does not precede")
	refuses("an unknown cell read", ok.replace("\"parts\":[{\"cell\":\"c\"}]", "\"parts\":[{\"cell\":\"d\"}]"), "unknown cell \"d\"")
	refuses("trailing bytes", "$ok x", "trailing data")
	val sheet = ok.replace("]}],\"events\"", "]},{\"kind\":\"sheet\",\"id\":\"s\",\"parent\":\"h0\",\"open\":{\"cell\":\"c\"},\"snapPoints\":[1],\"dismissible\":true,\"modal\":true},{\"kind\":\"element\",\"id\":\"h1\",\"element\":\"p\",\"parent\":\"s\"}],\"events\"")
		.replace("\"handler\":\"x\"}]", "\"handler\":\"x\"},{\"host\":\"s\",\"event\":\"dismiss\",\"handler\":\"x\"}]")
	check("decodes a sheet and its content", runCatching { Payload.decode(sheet.toByteArray()) }.getOrNull()?.nodes?.any { it is Node.Sheet && it.snapPoints == listOf(1.0) } == true) { runCatching { Payload.decode(sheet.toByteArray()) }.exceptionOrNull().toString() }
	check("decodes a sheet resting at one height below full", runCatching { Payload.decode(sheet.replace("\"snapPoints\":[1]", "\"snapPoints\":[0.5]").toByteArray()) }.getOrNull()?.nodes?.any { it is Node.Sheet && it.snapPoints == listOf(0.5) } == true) { "a sheet at [0.5] did not decode" }
	refuses("a sheet resting at no height", sheet.replace("\"snapPoints\":[1]", "\"snapPoints\":[0]"), "snapPoints")
	refuses("a sheet whose largest height is not full", sheet.replace("\"snapPoints\":[1]", "\"snapPoints\":[0.3,0.8]"), "snapPoints")
	refuses("a sheet in an arm of no branch", sheet.replace("\"modal\":true", "\"modal\":true,\"arm\":{\"branch\":\"b\",\"index\":0}"), "not a preceding branch")
	refuses("a sheet inside a sheet", sheet.replace("\"parent\":\"s\"}", "\"parent\":\"s\"},{\"kind\":\"sheet\",\"id\":\"s2\",\"parent\":\"s\",\"open\":{\"literal\":false},\"snapPoints\":[1],\"dismissible\":false,\"modal\":true}"), "has a Sheet node as its parent")
	refuses("a dismiss event on an element", sheet.replace("\"host\":\"s\",\"event\":\"dismiss\"", "\"host\":\"h0\",\"event\":\"dismiss\""), "names no sheet")
	val script = ok.replace("{\"op\":\"assign\",\"cell\":\"c\",\"value\":{\"literal\":1}}", "{\"op\":\"script\",\"fn\":\"fn:0\",\"type\":\"click\",\"bindings\":{\"c\":{\"cell\":\"c\"}}}")
		.replace("\"component\":\"C\"", "\"component\":\"C\",\"script\":{\"id\":\"s\",\"source\":\"\",\"services\":[\"timers\"]}")
	check("decodes a script op", runCatching { Payload.decode(script.toByteArray()) }.getOrNull()?.script?.services == listOf("timers")) { runCatching { Payload.decode(script.toByteArray()) }.exceptionOrNull().toString() }
	refuses("a script op with no script", script.replace(",\"script\":{\"id\":\"s\",\"source\":\"\",\"services\":[\"timers\"]}", ""), "no script")
	refuses("an unknown script service", script.replace("[\"timers\"]", "[\"workers\"]"), "unknown service \"workers\"")
	refuses("a script binding of an unknown cell", script.replace("{\"cell\":\"c\"}}}", "{\"cell\":\"d\"}}}"), "unknown cell \"d\"")
	refuses("an unknown script binding", script.replace("{\"cell\":\"c\"}}}", "{\"slot\":\"c\"}}}"), "unknown script binding")
	refuses("an unknown script op field", script.replace("\"fn\":\"fn:0\"", "\"fn\":\"fn:0\",\"this\":1"), "unknown field \"this\"")
	refuses("an activate event on a sheet", sheet.replace("\"host\":\"s\",\"event\":\"dismiss\"", "\"host\":\"s\",\"event\":\"activate\""), "names no element")
	pointerDecoding()
}

private fun pointerDecoding() {
	fun page(ops: String, host: String = "h0", event: String = "pointermove") = """{"version":"markless.native-view/0","component":"C","cells":[{"id":"c","name":"c","initial":0}],"nodes":[{"kind":"element","id":"h0","element":"div","parent":null},{"kind":"text","id":"h0:text0","parent":"h0","parts":[{"cell":"c"}]}],"events":[{"host":"$host","event":"$event","handler":"x"}],"handlers":[{"id":"x","ops":[$ops]}]}"""
	fun read(field: String, captures: String = """{"captures":{"event":"target"},"pointer":{"event":"pointerId"}}""") = """{"op":"assign","cell":"c","value":{"if":$captures,"whenTrue":{"event":"$field"},"whenFalse":{"literal":"free"}}}"""
	val capture = """{"op":"capture","node":{"event":"currentTarget"},"pointer":{"event":"pointerId"}}"""
	val release = """{"op":"capture","node":"h0","pointer":{"literal":1},"release":true}"""
	val fields = listOf("target", "currentTarget", "relatedTarget", "button", "buttons", "clientX", "clientY", "pointerId", "pointerType", "isPrimary", "timeStamp")
	val decoded = runCatching { Payload.decode(page((listOf(capture) + fields.map { read(it) } + release).joinToString(",")).toByteArray()) }
	check("decodes every pointer field, captures and the capture op", decoded.getOrNull()?.handlers?.single()?.ops?.size == fields.size + 2) { decoded.exceptionOrNull().toString() }
	for (name in listOf("pointerdown", "pointermove", "pointerup", "pointercancel", "pointerover", "pointerout", "pointerenter", "pointerleave"))
		check("decodes the $name event", runCatching { Payload.decode(page(read("clientX"), event = name).toByteArray()) }.isSuccess) { "" }
	val placed = Runtime(Payload.decode(page("""{"op":"assign","cell":"c","value":{"event":"clientX"}}""", event = "contextmenu").toByteArray()))
	val at = placed.dispatch("h0", EventName.ContextMenu, point = TouchPoint(x = 30.5, y = 4.0)).joinToString(",") { it.toJson() }
	check("a contextmenu handler reads the long press's place", at == """{"op":"text","node":"h0:text0","value":"30.5"}""") { at }
	refuses("a pointer event on a text", page(read("clientX"), host = "h0:text0"), "names no element")
	refuses("an unknown pointer field", page(read("offsetX")), "unknown event \"offsetX\"")
	refuses("captures without a pointer", page(read("clientX", """{"captures":{"event":"target"}}""")), "is missing \"pointer\"")
	refuses("captures with another field", page(read("clientX", """{"captures":{"event":"target"},"pointer":{"literal":1},"node":{"literal":1}}""")), "unknown field \"node\"")
	refuses("a capture op without a pointer", page("""{"op":"capture","node":"h0"}"""), "is missing \"pointer\"")
	refuses("a capture op without a node", page("""{"op":"capture","pointer":{"literal":1}}"""), "is missing \"node\"")
	refuses("a capture op with release false", page("""{"op":"capture","node":"h0","pointer":{"literal":1},"release":false}"""), "release must be true")
	refuses("a capture op with another field", page("""{"op":"capture","node":"h0","pointer":{"literal":1},"capture":true}"""), "unknown field \"capture\"")
	refuses("a capture op with a numeric node", page("""{"op":"capture","node":1,"pointer":{"literal":1}}"""), "must be an object")
	refuses("a capture op reading an unknown cell", page("""{"op":"capture","node":"h0","pointer":{"cell":"d"}}"""), "unknown cell \"d\"")
	val r = Runtime(Payload.decode(page("${read("clientX")},$release").toByteArray()))
	check("a move with no touch down is an error", runCatching { r.dispatch("h0", EventName.PointerMove) }.exceptionOrNull()?.message == "touch 1 is not down") { "" }
	check("pointerover is not dispatched", runCatching { r.dispatch("h0", EventName.PointerOver) }.exceptionOrNull()?.message == "pointerover is raised by the runtime, not dispatched") { "" }
	check("an activate carries no touch", runCatching { r.dispatch("h0", EventName.Activate, point = TouchPoint()) }.exceptionOrNull()?.message == "a activate event carries no touch") { "" }
	r.dispatch("h0", EventName.PointerDown)
	check("a second down of one touch is an error", runCatching { r.dispatch("h0", EventName.PointerDown) }.exceptionOrNull()?.message == "touch 1 is already down") { "" }
	val held = r.dispatch("h0", EventName.PointerMove, point = TouchPoint(1.0, 12.5, 3.0)).joinToString(",") { it.toJson() }
	check("a touch is captured to the element it went down on", held == """{"op":"text","node":"h0:text0","value":"12.5"}""") { held }
	val freed = r.dispatch("h0", EventName.PointerMove, point = TouchPoint(1.0, 20.0)).joinToString(",") { it.toJson() }
	check("a release frees it", freed == """{"op":"text","node":"h0:text0","value":"free"}""") { freed }
}

private fun styleExport(fixtures: File) {
	val bytes = File(fixtures, "counter.native-style.json").readBytes()
	val export = runCatching { StyleExport.decode(bytes) }
	check("decodes Dragon's counter export", export.isSuccess) { export.exceptionOrNull().toString() }
	export.getOrNull()?.let { e -> check("counter export button frame", e.assignments[0].byId["h2"]?.frame?.width == 311.953125) { "${e.assignments[0].byId["h2"]}" } }
	val toggle = runCatching { StyleExport.decode(File(fixtures, "ms-toggle.native-style.json").readBytes()) }
	check("decodes Dragon's /1 toggle export", toggle.isSuccess) { toggle.exceptionOrNull().toString() }
	toggle.getOrNull()?.let { t ->
		val s = t.stateFor("selected")
		val on = t.next(t.initial, s, JsValue.Bool(true))
		check("/1 next moves to the selected assignment", t.assignments[on].values.values.single() == JsValue.Bool(true)) { "${t.assignments[on].values}" }
		check("/1 next moves back", t.next(on, s, JsValue.Bool(false)) == t.initial) { "" }
		val err = runCatching { t.stateFor("other") }.exceptionOrNull()?.message
		check("/1 refuses a cell with no state", err?.contains("0 states") == true) { "$err" }
	}
	val text = String(bytes, Charsets.UTF_8)
	fun refusesStyle(name: String, changed: String, fragment: String) {
		val err = try { StyleExport.decode(changed.toByteArray()); null } catch (e: MarklessDecodeError) { e.message }
		check("style export refuses $name", err != null && err.contains(fragment)) { "error was: $err" }
	}
	refusesStyle("an unknown write kind", text.replace("\"kind\": \"text-color\"", "\"kind\": \"text-shadow\""), "unknown style write kind \"text-shadow\"")
	refusesStyle("an unknown schema", text.replace("native-style-export/0", "native-style-export/9"), "unknown style export schema")
	fun withVisibility(value: String) = text.replace("\"writes\": [\n      {", "\"writes\": [\n      { \"kind\": \"visibility\", \"value\": \"$value\", \"canvas\": false, \"key\": \"visibility\" },\n      {")
	check("the fixture gains visibility writes", withVisibility("hidden") != text) { "" }
	val hidden = runCatching { StyleExport.decode(withVisibility("hidden").toByteArray()) }
	check("decodes a visibility write", hidden.getOrNull()?.assignments?.get(0)?.byId?.get("h2")?.writes?.contains(StyleWrite.Visibility("hidden")) == true) { "${hidden.exceptionOrNull() ?: hidden.getOrNull()?.assignments?.get(0)?.byId?.get("h2")}" }
	refusesStyle("a visibility it does not know", withVisibility("gone"), "visibility")
	pressedStyles(text, ::refusesStyle)
}

/** A pressed button's `transform: scale(0.97)` and pre-composited `opacity: 0.85`, as Dragon writes them. */
private fun pressedStyles(text: String, refusesStyle: (String, String, String) -> Unit) {
	val writes = """{ "kind": "transform", "ops": [{ "fn": "scale", "x": { "kind": "px", "px": 0, "percent": 0 }, "y": { "kind": "px", "px": 0, "percent": 0 }, "angle": 0, "sx": 0.97, "sy": 0.97 }], "origin": { "x": { "kind": "percent", "px": 0, "percent": 50 }, "y": { "kind": "calc", "px": 2, "percent": 50 } }, "key": "dragonTransform" },
		{ "kind": "opacity-group", "opacity": 0.85, "backdrop": null, "painters": ["h1"], "after": "h0", "key": "dragonGroup" },"""
	fun pressed(edit: (String) -> String = { it }) = text.replace("\"writes\": [\n      {", "\"writes\": [\n      ${edit(writes)}\n      {")
	check("the fixture gains a pressed state's writes", pressed() != text) { "" }
	val decoded = runCatching { StyleExport.decode(pressed().toByteArray()) }
	val h2 = decoded.getOrNull()?.assignments?.get(0)?.byId?.get("h2")?.writes.orEmpty()
	val zero = TransformLength("px", 0.0, 0.0)
	check("decodes a transform write", StyleWrite.Transform(listOf(TransformFunction("scale", zero, zero, 0.0, 0.97, 0.97)), TransformLength("percent", 0.0, 50.0), TransformLength("calc", 2.0, 50.0)) in h2) { "${decoded.exceptionOrNull() ?: h2}" }
	check("decodes an opacity-group write", StyleWrite.OpacityGroup(0.85, null, listOf("h1"), "h0") in h2) { "${decoded.exceptionOrNull() ?: h2}" }
	val backdrop = runCatching { StyleExport.decode(pressed { it.replace("\"backdrop\": null", "\"backdrop\": \"h0\"").replace(", \"after\": \"h0\"", "") }.toByteArray()) }
	check("decodes a group's backdrop box, with no after", backdrop.getOrNull()?.assignments?.get(0)?.byId?.get("h2")?.writes?.contains(StyleWrite.OpacityGroup(0.85, "h0", listOf("h1"), null)) == true) { "${backdrop.exceptionOrNull() ?: backdrop.getOrNull()?.assignments?.get(0)?.byId?.get("h2")}" }
	refusesStyle("a transform function it does not draw", pressed { it.replace("\"fn\": \"scale\"", "\"fn\": \"skewX\"") }, "transform function \"skewX\"")
	refusesStyle("a transform length kind it does not know", pressed { it.replace("\"kind\": \"calc\"", "\"kind\": \"em\"") }, "transform length kind \"em\"")
	refusesStyle("a transform under another key", pressed { it.replace("\"key\": \"dragonTransform\"", "\"key\": \"transform\"") }, "expected dragonTransform")
	refusesStyle("an opaque opacity group", pressed { it.replace("\"opacity\": 0.85", "\"opacity\": 1") }, "opacity-group opacity 1.0 is not in (0, 1)")
	refusesStyle("a painter that is not an id", pressed { it.replace("\"painters\": [\"h1\"]", "\"painters\": [1]") }, "painters")
	refusesStyle("a filter group", pressed { it.replace("\"kind\": \"opacity-group\"", "\"kind\": \"filter-group\"") }, "unknown style write kind \"filter-group\"")
	val alpha = { edit: (String) -> String -> pressed { edit(it.replace("{ \"kind\": \"opacity-group\", \"opacity\": 0.85, \"backdrop\": null, \"painters\": [\"h1\"], \"after\": \"h0\", \"key\": \"dragonGroup\" }", "{ \"kind\": \"opacity\", \"opacity\": 0.85, \"key\": \"alpha\" }")) } }
	check("the fixture's group becomes a plain opacity", alpha { it } != pressed()) { "" }
	val plain = runCatching { StyleExport.decode(alpha { it }.toByteArray()) }
	check("decodes a plain opacity write", plain.getOrNull()?.assignments?.get(0)?.byId?.get("h2")?.writes?.contains(StyleWrite.Opacity(0.85)) == true) { "${plain.exceptionOrNull() ?: plain.getOrNull()?.assignments?.get(0)?.byId?.get("h2")}" }
	refusesStyle("an opaque plain opacity", alpha { it.replace("\"opacity\": 0.85, \"key\": \"alpha\"", "\"opacity\": 1, \"key\": \"alpha\"") }, "opacity 1.0 is not in [0, 1)")
	refusesStyle("a plain opacity under another key", alpha { it.replace("\"key\": \"alpha\"", "\"key\": \"opacity\"") }, "alpha")
	check("a group without unstable paint lists none", (h2.firstOrNull { it is StyleWrite.OpacityGroup } as? StyleWrite.OpacityGroup)?.unstable == emptyList<String>()) { "$h2" }
	val unstable = runCatching { StyleExport.decode(pressed { it.replace("\"after\": \"h0\",", "\"after\": \"h0\", \"unstable\": [\"h1\", \"h0\"],") }.toByteArray()) }
	check("decodes a group's unstable earlier paint", unstable.getOrNull()?.assignments?.get(0)?.byId?.get("h2")?.writes?.contains(StyleWrite.OpacityGroup(0.85, null, listOf("h1"), "h0", listOf("h1", "h0"))) == true) { "${unstable.exceptionOrNull() ?: unstable.getOrNull()?.assignments?.get(0)?.byId?.get("h2")}" }
	refusesStyle("unstable paint that is not ids", pressed { it.replace("\"after\": \"h0\",", "\"after\": \"h0\", \"unstable\": [3],") }, "unstable")
	refusesStyle("unstable paint that is not a list", pressed { it.replace("\"after\": \"h0\",", "\"after\": \"h0\", \"unstable\": \"h1\",") }, "unstable")
	refusesStyle("a group field it does not know", pressed { it.replace("\"after\": \"h0\",", "\"after\": \"h0\", \"stable\": [],") }, "stable")
}

// A route whose interaction states sit in their own file, as the build ships it: each state is read when its entry is first
// read, and every entry is the one the inline route gives.
private fun statesApart(fixtures: File) {
	val bytes = File(fixtures, "s49-pressed-focused.native-app-style.json").readBytes()
	val root = Json.parse(bytes).obj("app style")
	val target = root.getValue("targets").obj("targets").getValue("android").obj("android")
	val files = HashMap<String, ByteArray>()
	val routes = target.getValue("routes").arr("routes").mapIndexed { k, r ->
		val route = LinkedHashMap(r.obj("route"))
		route["interaction"]?.obj("interaction")?.let { interaction ->
			val out = java.io.ByteArrayOutputStream()
			val offsets = arrayListOf(0)
			val levels = interaction.getValue("levels").arr("levels").map { l ->
				val level = LinkedHashMap(l.obj("level"))
				val states = level.getValue("states").arr("states")
				for (state in states) out.write(state.text().toByteArray()).also { offsets += out.size() }
				level["states"] = Json.Num(states.size.toDouble())
				Json.Obj(level)
			}
			files["styles/$k.states.json"] = out.toByteArray()
			route["interaction"] = Json.Obj(linkedMapOf("levels" to Json.Arr(levels), "states" to Json.Obj(linkedMapOf("file" to Json.Str("styles/$k.states.json"), "offsets" to Json.Arr(offsets.map { Json.Num(it.toDouble()) })))))
		}
		route["clipping"] = Json.Arr(emptyList())
		route["faces"] = Json.Arr(listOf(Json.Str("sha256:$k"), Json.Str("system:system-ui:400")))
		files["styles/$k.json"] = Json.Obj(route).text().toByteArray()
		Json.Obj(linkedMapOf("pattern" to route.getValue("pattern"), "file" to Json.Str("styles/$k.json")))
	}
	val index = Json.Obj(LinkedHashMap(root).also { it["targets"] = Json.Obj(linkedMapOf("android" to Json.Obj(LinkedHashMap(target).also { t -> t["routes"] = Json.Arr(routes) }))) }).text().toByteArray()
	check("the fixture has a route with its states apart", files.keys.any { it.endsWith(".states.json") }) { "${files.keys}" }
	val app = runCatching { StyleExport.openApp(index) { files.getValue(it) } }
	check("opens an app style whose states sit in their own file", app.isSuccess) { app.exceptionOrNull().toString() }
	val whole = StyleExport.decodeApp(bytes)
	for ((k, pattern) in (app.getOrNull()?.patterns ?: emptySet()).withIndex()) {
		val opened = runCatching { app.getOrNull()!!.route(pattern)!! }
		check("$pattern: decodes with its states apart", opened.isSuccess) { opened.exceptionOrNull().toString() }
		val got = opened.getOrNull() ?: continue
		val want = whole.getValue(pattern)
		check("$pattern: keeps the faces its route lists, in order", got.pageFaces == listOf("sha256:$k", "system:system-ui:400")) { "${got.pageFaces}" }
		check("$pattern: an inline route without faces lists none", want.pageFaces.isEmpty()) { "${want.pageFaces}" }
		check("$pattern: the same entries, read last to first, as the inline route's", got.assignments.size == want.assignments.size && got.assignments.indices.reversed().all { got.assignments[it] == want.assignments[it] }) { "${got.assignments.size} of ${want.assignments.size}" }
		check("$pattern: the same interaction levels", got.interaction == want.interaction) { "" }
	}
	val (file, states) = files.entries.first { it.key.endsWith(".states.json") }
	val short = HashMap(files).also { it[file] = states + " ".toByteArray() }
	val refused = runCatching { StyleExport.openApp(index) { short.getValue(it) }.let { a -> a.patterns.forEach { p -> a.route(p) } } }
	check("refuses states whose offsets do not split their file", refused.exceptionOrNull()?.message?.contains("the offsets do not split its file") == true) { refused.exceptionOrNull().toString() }
}

// App styles as the build ships them (nativeAppStyleFiles in app-style.ts): each route's plan in its own file, which the
// phone reads as the text Dragon is sent once. Each route lays out from the same plan as the whole app style's.
// A plan as Dragon lays it out: each entry with its variant's layout tree in place of its number, however the build numbers variants.
private fun laidOut(text: String): Json {
	val plan = Json.parse(text) as Json.Obj
	val variants = (plan.fields["variants"] as Json.Arr?)?.items ?: return plan
	val fields = LinkedHashMap(plan.fields).also { it.remove("variants") }
	fields["assignments"]?.let { entries ->
		fields["assignments"] = Json.Arr((entries as Json.Arr).items.map { e ->
			val entry = LinkedHashMap((e as Json.Obj).fields)
			entry["variant"] = variants[(entry.getValue("variant") as Json.Num).value.toInt()]
			Json.Obj(entry)
		})
	}
	return Json.Obj(fields)
}

private fun planApart(fixtures: File, name: String) {
	val shipped = Json.parse(File(fixtures, "$name.files.json").readBytes()).obj("files fixture")
	val files = shipped.getValue("files").obj("files").mapValues { (_, text) -> text.str("file").toByteArray() }
	check("$name: a route's plan sits in its own file", files.keys.any { it.endsWith(".plan.json") }) { "${files.keys}" }
	val index = files.getValue(shipped.getValue("index").str("index"))
	val app = StyleExport.openApp(index) { files.getValue(it) }
	val whole = StyleExport.decodeApp(File(fixtures, "$name.native-app-style.json").readBytes())
	for (pattern in app.patterns) {
		val got = app.route(pattern)!!
		val want = whole.getValue(pattern)
		val (gp, wp) = got.plan!! to want.plan!!
		check("$name $pattern: Dragon is sent the same plan", laidOut(gp.whole) == laidOut(wp.whole)) { gp.whole.take(200) }
		// The build renumbers a factored page's combinations (productByArithmetic): a combination is matched by its state values.
		val key = { e: StyleExport, a: Int -> e.values(a).entries.sortedBy { it.key }.joinToString { "${it.key}=${it.value}" } }
		val wanted = want.next.indices.associateBy { key(want, it) }
		val same = { a: Int -> if (gp.grouped) wanted[key(got, a)] ?: -1 else a }
		check("$name $pattern: each entry's plan is the same", (if (gp.grouped) got.next.indices else got.assignments.indices).all { a -> same(a) >= 0 && laidOut(gp.of(listOf(a))) == laidOut(wp.of(listOf(same(a)))) && gp.entries(listOf(a)) == wp.entries(listOf(same(a))) }) { "" }
		if (!gp.grouped) check("$name $pattern: the plan with every entry is the same", laidOut(gp.text) == laidOut(wp.text)) { "" }
		val variants = { p: String -> ((Json.parse(p) as Json.Obj).fields["variants"] as Json.Arr?)?.items }
		check("$name $pattern: each layout variant is written once", variants(gp.whole)?.let { it.toSet().size == it.size } != false) { "" }
		check("$name $pattern: the same inline boxes and names", got.inlineBoxes == want.inlineBoxes && got.planNames.indices.all { got.planNames[it] == want.planNames[it] }) { "" }
	}
	val (file, plan) = files.entries.first { it.key.endsWith(".plan.json") }
	val short = HashMap(files).also { it[file] = plan.copyOf(plan.size / 2) }
	val refused = runCatching { StyleExport.openApp(index) { short.getValue(it) }.let { a -> a.patterns.forEach { p -> a.route(p) } } }
	check("$name: refuses a plan file its entry ranges do not fit", refused.exceptionOrNull()?.message?.contains("not in order inside its file") == true) { refused.exceptionOrNull().toString() }
}

// A factored page's entry is composed on the phone; an img in it that draws an image its app loads needs its content box placed,
// as an ungrouped page's is, or a repaint before the page's first layout at the screen's size has none to draw it in.
private fun factoredRuntimeImage(fixtures: File) {
	val image = "{\"kind\":\"runtime-image\",\"fit\":\"cover\",\"position\":[{\"kind\":\"percent\",\"value\":50},{\"kind\":\"percent\",\"value\":50}],\"layer\":true,\"pixelated\":false,\"absent\":null,\"key\":\"dragonRuntimeImage\",\"content\":{\"x\":384,\"y\":384,\"width\":6400,\"height\":3200}}"
	val text = File(fixtures, "state-groups.native-style.json").readText()
	val withImage = Regex("(\"id\":\"h1\"[^\\[]*?\"writes\":\\[)").replace(text) { it.value + image + "," }
	check("the fixture's h1 boxes take an image write", withImage != text) { "no h1 box" }
	val export = StyleExport.decode(withImage.toByteArray())
	val images = export.assignments.indices.flatMap { n -> export.assignments[n].nodes.filter { it.runtimeImage != null && it.frame != null }.map { n to it } }
	check("every factored entry has the img", images.isNotEmpty()) { "none" }
	val unplaced = images.firstOrNull { it.second.runtimeImagePlace == null }
	check("a factored entry's img has its content box placed", unplaced == null) { "entry ${unplaced?.first} ${unplaced?.second?.id}" }
}

// The groups fixture with its product written as arithmetic by the build (productByArithmetic in app-style.ts): every entry,
// transition and plan entry is the one the stored tables give, the combinations renumbered as mixed-radix numbers.
private fun productArithmetic(fixtures: File) {
	val tables = StyleExport.decode(File(fixtures, "state-groups.native-style.json").readBytes())
	val decoded = runCatching { StyleExport.decode(File(fixtures, "state-groups-arithmetic.native-style.json").readBytes()) }
	check("decodes a product written as arithmetic", decoded.isSuccess) { decoded.exceptionOrNull().toString() }
	val got = decoded.getOrNull() ?: return
	check("as many combinations and entries as the stored tables", got.next.size == tables.next.size && got.assignments.size == tables.assignments.size) { "${got.next.size} ${got.assignments.size}" }
	for (e in listOf(tables, got)) {
		val states = e.interaction.flatMap { it.entries }
		check("each combination's interaction states follow the combinations, in combination order", e.interaction.size == e.next.size && states == (e.next.size until e.assignments.size).toList()) { "$states" }
	}
	val key = { e: StyleExport, a: Int -> e.values(a).entries.sortedBy { it.key }.joinToString { "${it.key}=${it.value}" } }
	val old = tables.next.indices.associateBy { key(tables, it) }
	val map = got.next.indices.map { n -> old[key(got, n)] ?: -1 }
	check("every combination is one of the stored tables'", map.none { it < 0 } && map.toSet().size == map.size) { "$map" }
	if (map.any { it < 0 }) return
	val wrong = got.next.indices.firstOrNull { n ->
		val a = map[n]
		got.assignments[n] != tables.assignments[a] || got.planNames[n] != tables.planNames[a] || got.plan!!.of(listOf(n)) != tables.plan!!.of(listOf(a)) ||
			got.next[n].withIndex().any { (s, column) -> column.map { map[it] } != tables.next[a][s] }
	}
	check("each combination's entry, plan entries, names and transitions are the stored tables'", wrong == null) { "combination $wrong" }
	check("the initial combination is the stored initial", map[got.initial] == tables.initial) { "${got.initial}" }
	val numbered = got.next as? dev.markless.mobile.style.NumberedCombinations
	val misnumbered = got.next.indices.firstOrNull { n ->
		val values = got.values(n)
		val digits = got.states.map { st -> st.domain.indexOfFirst { Js.strictEquals(it, values.getValue(st.key)) } }
		val first = got.next.indices.first { a -> got.states.all { Js.strictEquals(got.values(a).getValue(it.key), values.getValue(it.key)) } }
		numbered?.combination(digits) != first
	}
	check("the combination for a set of state values is the first that has them", numbered != null && misnumbered == null) { "combination $misnumbered" }
	check("a stored next table numbers no combination", tables.next !is dev.markless.mobile.style.NumberedCombinations) { "" }
	val broken = File(fixtures, "state-groups-arithmetic.native-style.json").readText().replaceFirst("\"entries\":[", "\"entries\":[99,")
	val refused = runCatching { StyleExport.decode(broken.toByteArray()) }.exceptionOrNull()?.message
	check("refuses a table lookup of the wrong size", refused?.contains("entries for its states'") == true) { "error was: $refused" }
}

// Factored states (dragon.native-style-export/2): Dragon's groups fixture, whose page, state:a, state:b and branch-site:0 tables
// the host combines. Every entry (each combination, then its interaction states) must be what Dragon's reference composes
// (state-groups.expected.json, from packages/mobile/src/harness/state-groups-fixture.ts): values, root paint, nodes, plan, names.
private fun stateGroups(fixtures: File, name: String, combinations: Int) {
	val expectedJson = Json.parse(File(fixtures, "$name.expected.json").readBytes()).obj("expected")
	val pool = expectedJson.field("nodes", "expected").arr("nodes")
	val entries = expectedJson.field("android", "expected").obj("android").field("entries", "android").arr("entries").map { it.obj("entry") }
	// The expected entries as a plain export, decoded as any page's: the host's nodes and paint are compared by value.
	val plain = "{\"schema\":\"dragon.native-style-export/1\",\"targets\":{\"android\":{\"backend\":\"android-views\",\"viewport\":{\"width\":412,\"height\":915},\"dpr\":2.625,\"states\":[],\"initial\":0,\"assignments\":[" +
		entries.joinToString(",") { e -> "{\"values\":${e.getValue("values").text()},\"canvas\":${e.getValue("canvas").text()},\"bodyBackground\":${e.getValue("bodyBackground").text()},\"nodes\":[${e.getValue("nodes").arr("nodes").joinToString(",") { pool[it.num("node").toInt()].text() }}]}" } +
		"],\"next\":[${entries.joinToString(",") { "[]" }}]}}}"
	val want = StyleExport.decode(plain.toByteArray())
	val exportText = File(fixtures, "$name.native-style.json").readBytes()
	val product = Json.parse(exportText).obj("export").field("targets", "export").obj("targets").field("android", "targets").obj("android").field("product", "android").obj("product")
	val nextWritten = product.field("next", "product").arr("next").map { row -> row.arr("row").map { column -> column.arr("column").map { it.num("cell").toInt() } } }
	val text = exportText.decodeToString()
	val tableAt = text.lastIndexOf("\"next\":[[[0,4]")
	check("$name: the android product's next table starts [[[0,4]", tableAt >= 0) { "" }
	val past = text.substring(0, tableAt) + "\"next\":[[[0,$combinations]" + text.substring(tableAt + "\"next\":[[[0,4]".length)
	val refused = try { StyleExport.decode(past.toByteArray()); null } catch (e: MarklessDecodeError) { e.message }
	check("$name: a next table that reaches past the combinations is refused", refused?.contains("next table names no combination") == true) { "error was: $refused" }
	val planEntries = Json.parse(exportText).obj("export").field("targets", "export").obj("targets").field("android", "targets").obj("android").field("plan", "android").obj("plan").field("assignments", "plan").arr("assignments")
	for ((what, decoded) in listOf(
		"$name's export" to runCatching { StyleExport.decode(exportText) },
		"$name's app style" to runCatching { StyleExport.decodeApp(File(fixtures, "$name.native-app-style.json").readBytes()).getValue("/") },
	)) {
		check("decodes the factored page from $what", decoded.isSuccess) { decoded.exceptionOrNull().toString() }
		val got = decoded.getOrNull() ?: continue
		check("$what: one entry per combination and interaction state", got.assignments.size == entries.size) { "${got.assignments.size} entries, ${entries.size} expected" }
		check("$what: $combinations combinations of the four tables", got.next.size == combinations) { "${got.next.size} combinations" }
		check("$what: the next table reads as the export writes it", got.next == nextWritten) { "${got.next.take(2)} != ${nextWritten.take(2)}" }
		if (name.endsWith("stacked")) check("$what: its layer items sort by layer and z-index", got.assignments.any { a -> a.nodes.count { n -> n.writes.any { it is StyleWrite.PaintOrder } } >= 3 }) { "no combination with three layer items" }
		var bad = 0
		var first = ""
		for (k in entries.indices) {
			val a = got.assignments[k]
			val w = want.assignments[k]
			val nodes = a.nodes.map { it.copy(lines = null) }
			val parts = Json.parse(got.plan!!.of(listOf(k))).obj("plan").field("assignments", "plan").arr("assignments").map { it.text() }
			val wantParts = entries[k].getValue("parts").arr("parts").map { planEntries[it.num("part").toInt()].text() }
			val names = entries[k].getValue("names").obj("names").mapValues { it.value.str("name") }
			val problem = when {
				a.values != w.values -> "values ${a.values} != ${w.values}"
				got.values(k) != w.values -> "values without composing ${got.values(k)} != ${w.values}"
				a.canvas != w.canvas || a.body != w.body -> "root paint ${a.canvas}/${a.body} != ${w.canvas}/${w.body}"
				nodes != w.nodes -> "nodes ${nodes.zip(w.nodes).firstOrNull { (x, y) -> x != y } ?: (nodes.size to w.nodes.size)}"
				parts != wantParts -> "plan entries differ"
				got.planNames[k] != names -> "names ${got.planNames[k]} != $names"
				else -> null
			}
			if (problem != null) { bad++; if (first.isEmpty()) first = "entry $k: $problem" }
		}
		check("$what: every entry is the one Dragon's reference composes", bad == 0) { "$bad of ${entries.size} differ; $first" }
		check("$what: a factored page's layout line names each group's entry", got.plan!!.groupsLine == ",\"groups\":[0,0,0]") { got.plan!!.groupsLine }
		// Each entry's band twins, read from the state program, are every assignment whose values differ from its only in the band.
		check("$what: the fixture has @media bands", got.bandState >= 0) { "" }
		val twinsWrong = got.assignments.indices.firstOrNull { k ->
			val values = got.values(k)
			val alike = got.next.indices.filter { a -> got.values(a).all { (key, value) -> key == BAND_KEY || values[key]?.let { Js.strictEquals(it, value) } == true } }.toSet() + k
			got.bandTwins(k) != alike
		}
		check("$what: each entry's band twins are the assignments that differ from it only in the band", twinsWrong == null) { "entry $twinsWrong: ${twinsWrong?.let { got.bandTwins(it) }}" }
		// A page area that can select only one band lays out only the twin in it, besides the entry and its assignment.
		val bandWrong = got.assignments.indices.flatMap { k -> got.bands!!.bands.indices.map { k to it } }.firstOrNull { (k, band) ->
			val inBand = got.bandTwins(k).filter { a -> a == k || a == got.assignmentOf(k) || got.values(a)[BAND_KEY]?.let { Js.strictEquals(it, JsValue.Num(band.toDouble())) } == true }.toSet()
			got.bandTwins(k, setOf(band)) != inBand
		}
		check("$what: an entry's band twins in one band are the twin in it", bandWrong == null) { "entry and band $bandWrong" }
	}
}

/** The plan a layout line reads, as Dragon's harness makes it: the plan sent once ([LayoutPlan.whole]) holding only the entries the line names. */
private fun laidPlan(plan: LayoutPlan, line: Map<String, Json>): Json {
	val whole = Json.parse(plan.whole).obj("plan")
	val entries = line["entries"]?.arr("entries") ?: return Json.Obj(LinkedHashMap(whole))
	val all = whole.field("assignments", "plan").arr("assignments")
	val fields = LinkedHashMap(whole)
	fields["assignments"] = Json.Arr(entries.map { all[it.num("entry").toInt()] })
	return Json.Obj(fields)
}

// A list's rows on a factored page (factored-rows.native-style.json: Dragon's rows example with a page state beside the row's
// h5#class): each row is laid out from the entry, at its own combination, of the table that owns its boxes.
private fun factoredRows(fixtures: File) {
	val bytes = File(fixtures, "factored-rows.native-style.json").readBytes()
	val decoded = runCatching { StyleExport.decode(bytes) }
	check("decodes a factored page with list rows", decoded.isSuccess) { decoded.exceptionOrNull().toString() }
	val style = decoded.getOrNull() ?: return
	val plan = style.plan!!
	val repeat = style.planRepeats.single()
	val rowState = style.states.indexOfFirst { it.key == "h5#class" }
	val pageState = style.states.indexOfFirst { it.key == "h7#class" }
	// The table that owns the row's boxes: 0 the page's, else 1 + the plan group whose boxes it is.
	val planGroups = Json.parse(bytes).obj("export").field("targets", "export").obj("targets").field("android", "targets").obj("android").field("plan", "android").obj("plan").field("groups", "plan").arr("groups")
	val owner = 1 + planGroups.indexOfFirst { g -> g.obj("group").field("owned", "group").arr("owned").any { it == Json.Str(repeat.template[0]) } }
	check("a plan group owns the row's boxes", owner > 0) { "${repeat.template}" }
	fun entriesOf(plan: Json) = plan.obj("plan").field("assignments", "plan").arr("assignments").map { it.text() }
	val tables = entriesOf(Json.parse(plan.of(listOf(0)))).size
	var beyond = 0
	var laidRows = 0
	var shown = -1
	for (c in style.next.indices) {
		val lines = ArrayList<String>()
		val rows = { a: Int -> mapOf(repeat.id to listOf("a" to 0, "b" to 1, "c" to 1).map { (key, v) -> LaidOutRow(key, style.next[a][rowState][v], mapOf("h6:text0" to key)) }) }
		runCatching { style.laidOut(412.0, 915.0, 2.625, { _, _ -> "[\"error\"]" }, rows = rows, rowsLayout = { sent, line -> check("combination $c: the plan sent is the page's", sent === plan) { "" }; lines.add(line); "[\"error\"]" }, entries = setOf(c)) }
		val line = Json.parse(lines.singleOrNull() ?: continue).obj("line")
		check("combination $c: the line holds no plan", "plan" !in line) { line.keys.toString() }
		val got = entriesOf(laidPlan(plan, line))
		val page = entriesOf(Json.parse(plan.of(listOf(c))))
		check("combination $c: the page's entries come first, as before", got.take(tables) == page) { "$got" }
		check("combination $c: the line names each group's first entry", line.getValue("groups").text() == plan.groupsLine.substringAfter(':')) { line.getValue("groups").text() }
		check("combination $c: each entry is sent once", got.size == got.distinct().size) { "$got" }
		val listed = line.field("rows", "line").arr("rows").single().obj("list").field("rows", "list").arr("rows").map { it.obj("row") }
		if (listed.isNotEmpty()) shown = c
		for (row in listed) {
			val at = row.field("assignment", "row").num("assignment").toInt()
			val reached = style.next[c][rowState][if (row.getValue("key") == Json.Str("a")) 0 else 1]
			check("combination $c row ${row.getValue("key").text()}: laid out from the owning table's entry at the row's combination", got.getOrNull(at) == entriesOf(Json.parse(plan.of(listOf(reached))))[owner]) { "row sent $at of $got" }
			if (at >= tables) beyond++
			laidRows++
		}
	}
	check("a factored page lays out its rows", laidRows > 0) { "no line had rows" }
	check("a row in another state of its table is laid out from an entry sent after the page's", beyond > 0) { "every row took a page entry" }
	// A row that reaches another value of the page's h7#class: its states change a table that does not own its boxes.
	val refused = runCatching {
		style.laidOut(412.0, 915.0, 2.625, { _, _ -> "[\"error\"]" }, rows = { a -> mapOf(repeat.id to listOf(0, 1).map { v -> LaidOutRow("r$v", style.next[a][pageState][v], emptyMap()) }) }, rowsLayout = { _, _ -> "[\"error\"]" }, entries = setOf(shown))
	}.exceptionOrNull()?.message
	check("a row whose states change a table that does not own its boxes is refused", refused?.contains("which does not own the row's boxes") == true) { "error was: $refused" }
}

private fun dashedBorders(fixtures: File) {
	val text = File(fixtures, "u17-borders-dashed.native-style.json").readText()
	val export = runCatching { StyleExport.decode(text.toByteArray()) }
	check("decodes the u17 export's border operations", export.isSuccess) { export.exceptionOrNull().toString() }
	export.getOrNull()?.let { e ->
		val byId = e.assignments[0].byId
		check("a dashed box carries Dragon's fills", (byId["h2"]?.borderOps?.ops?.count { it.op == "fill" } ?: 0) > 20) { "${byId["h2"]?.borderOps}" }
		check("a dotted box carries dots", byId["h3"]?.borderOps?.ops?.any { it.op == "dot" } == true) { "${byId["h3"]?.borderOps}" }
		check("a solid box carries none", byId["h5"]?.borderOps == null) { "${byId["h5"]?.borderOps}" }
	}
	val err = try { StyleExport.decode(text.replace("\"op\": \"dot\"", "\"op\": \"arc\"").toByteArray()); null } catch (e: MarklessDecodeError) { e.message }
	check("style export refuses an unknown border operation", err?.contains("unknown border operation \"arc\"") == true) { "error was: $err" }
}

// The u134 rung's export (proofs/u134-outline): a rounded solid ring with an offset, a double, a dashed and a groove ring, and an
// outline on the middle of three cells in a row.
private fun outlines(fixtures: File) {
	val text = File(fixtures, "u134-outline.native-style.json").readText()
	fun editing(id: String, change: (LinkedHashMap<String, Json>) -> Unit): String {
		val root = Json.parse(text) as Json.Obj
		val android = ((root.fields.getValue("targets") as Json.Obj).fields.getValue("android") as Json.Obj).fields
		for (a in (android.getValue("assignments") as Json.Arr).items) for (n in ((a as Json.Obj).fields.getValue("nodes") as Json.Arr).items) {
			val node = (n as Json.Obj).fields
			if (node["id"] == Json.Str(id)) change(node)
		}
		return root.text()
	}
	fun adding(write: String, id: String) = editing(id) { node -> node["writes"] = Json.Arr((node.getValue("writes") as Json.Arr).items + Json.parse(write)) }
	fun outlineWrite(id: String, change: (LinkedHashMap<String, Json>) -> Unit) = editing(id) { node ->
		for (w in (node.getValue("writes") as Json.Arr).items) (w as Json.Obj).fields.takeIf { it["kind"] == Json.Str("outline") }?.let(change)
	}
	fun refusal(changed: String): String? {
		val e = try { StyleExport.decode(changed.toByteArray()) } catch (x: MarklessDecodeError) { return x.message }
		return try {
			for (a in e.assignments) for (n in a.nodes) OutlinePaint.of(n, a, { it != "html" && it != "body" }, OutlinePaint.postOrder(a.nodes), e.dpr)
			null
		} catch (x: MarklessDecodeError) { x.message }
	}
	val export = runCatching { StyleExport.decode(text.toByteArray()) }
	check("decodes the u134 export's outline writes", export.isSuccess) { export.exceptionOrNull().toString() }
	export.getOrNull()?.let { e ->
		val narrow = e.assignments[0]
		val isView = { id: String -> id != "html" && id != "body" }
		fun outline(a: dev.markless.mobile.style.Assignment, id: String) = OutlinePaint.of(a.byId.getValue(id), a, isView, OutlinePaint.postOrder(a.nodes), e.dpr)
		val ring = outline(narrow, "h2")
		check("a rounded outline keeps its computed values", ring?.style == "solid" && ring.width == 3.0 && ring.offset == 4.0 && ring.color == Rgba(230, 57, 70, 255)) { "$ring" }
		// 222.03125 device px from the page, 953 by 125: the snapped border box.
		check("the outlined box is snapped in page device px", ring?.edges == listOf(63.0, 222.0, 1016.0, 347.0)) { "$ring" }
		check("a rounded outline has its radii and borders", ring?.radii == List(8) { false to 14.0 } && ring.borders.all { it > 0.0 }) { "$ring" }
		check("html's outline is drawn in the page's top view", ring?.host == "h0" && ring.hostX == 0.0 && ring.hostY == 0.0) { "$ring" }
		val groove = outline(narrow, "h5")
		check("a groove outline has its lighter and darker tones", groove?.tones == listOf(Rgba(141, 153, 174, 255), Rgba(141, 153, 174, 255), Rgba(73, 79, 90, 255))) { "$groove" }
		check("a double outline is square and one colour", outline(narrow, "h3")?.let { it.style == "double" && it.radii.all { r -> r.second == 0.0 } && it.tones.distinct().size == 1 } == true) { "" }
		check("a box without an outline has none", outline(narrow, "h7") == null) { "" }
		val marked = outline(narrow, "h8")
		check("an outline in a row is drawn in the page's top view", marked?.host == "h0" && marked.edges == listOf(381.0, 860.0, 698.0, 972.0)) { "$marked" }
		val orders = listOf("h2", "h3", "h4", "h5", "h8").map { outline(narrow, it)?.order ?: -1 }
		check("outlines are ordered as the boxes are in the tree", orders == orders.sorted() && orders.distinct().size == 5 && orders.all { it >= 0 }) { "$orders" }
		val wide = outline(e.assignments[1], "h2")
		check("the outline follows its write into another assignment", wide?.width == 6.0 && wide.offset == 8.0) { "$wide" }
	}
	val solid = """{ "kind": "outline", "style": "solid", "width": 2, "offset": 0, "color": { "r": 0, "g": 0, "b": 0, "alpha": 255 }, "tones": null, "radii": null, "layer": "html", "key": "dragonOutline.rings" }"""
	val withRow = StyleExport.decode(adding(solid, "h6").toByteArray()).assignments[0]
	val rowOrder = OutlinePaint.of(withRow.byId.getValue("h6"), withRow, { it != "html" && it != "body" }, OutlinePaint.postOrder(withRow.nodes), 2.625)?.order
	val cellOrder = OutlinePaint.of(withRow.byId.getValue("h8"), withRow, { it != "html" && it != "body" }, OutlinePaint.postOrder(withRow.nodes), 2.625)?.order
	check("a box's own outline is drawn after its descendants' outlines", rowOrder != null && cellOrder != null && cellOrder < rowOrder) { "$cellOrder $rowOrder" }
	fun refuses(name: String, changed: String, fragment: String) {
		val err = refusal(changed)
		check("outline refuses $name", err?.contains(fragment) == true) { "error was: $err" }
	}
	refuses("a later layer box placed outside its view", adding("""{ "kind": "paint-order", "host": "html", "bucket": 1, "rank": 0, "index": 0, "key": "dragonStacking.order" }""", "h0"), "which html paints over outlines, is placed in the page")
	refuses("an outline inside a clip", adding("""{ "kind": "padding-box-clip", "key": "dragonClip.frame" }""", "h6"), "past h6, which clips or scrolls")
	val ownClip = editing("h2") { node ->
		node["writes"] = Json.Arr((node.getValue("writes") as Json.Arr).items.map { w ->
			val f = (w as Json.Obj).fields
			if (f["kind"] == Json.Str("outline")) Json.Obj(LinkedHashMap(f).apply { put("layer", Json.Str("h2")) }) else w
		} + Json.parse("""{ "kind": "padding-box-clip", "key": "dragonClip.frame" }"""))
	}
	check("a box that clips draws its own outline, outside its clip", refusal(ownClip) == null) { "error was: ${refusal(ownClip)}" }
	refuses("another key", outlineWrite("h2") { it["key"] = Json.Str("dragonOutline.frame") }, "an outline write's key is dragonOutline.rings")
	refuses("auto", outlineWrite("h2") { it["style"] = Json.Str("auto") }, "outline style auto has no native paint")
	refuses("a groove outline without tones", outlineWrite("h5") { it["tones"] = Json.Null }, "a groove outline needs lighter and darker colours")
	refuses("a zero width", outlineWrite("h3") { it["width"] = Json.Num(0.0) }, "outline width 0.0 or offset 0.0 is out of range")
}

// The u122 rung's export (proofs/u122-box-shadow): an outer, an inset and a rounded spread shadow.
private fun boxShadows(fixtures: File) {
	val text = File(fixtures, "u122-box-shadow.native-style.json").readText()
	val export = runCatching { StyleExport.decode(text.toByteArray()) }
	check("decodes the u122 export's box-shadow writes", export.isSuccess) { export.exceptionOrNull().toString() }
	export.getOrNull()?.let { e ->
		val short = e.assignments[0]
		val outer = ShadowPaint.of(short.byId.getValue("h2"), short, e.dpr)
		check("an outer shadow keeps its computed values", outer?.shadows == listOf(Shadow(false, 0.0, 2.0, 6.0, 0.0, Rgba(0, 0, 0, 51)))) { "$outer" }
		check("an outer shadow is only outer", outer?.hasOuter == true && outer.hasInset == false) { "$outer" }
		// 52.5 and 222.03125 device px from the page, 974 by 125.5: the snapped border box.
		check("the box is snapped in page device px", outer?.box?.edges == listOf(53.0, 222.0, 1027.0, 348.0)) { "${outer?.box}" }
		// The white canvas, then main's background; html's and body's transparent writes paint nothing.
		check("the backdrop is the canvas and main", outer?.backdrop?.map { it.background } == listOf(Rgba(255, 255, 255, 255), Rgba(244, 241, 234, 255))) { "${outer?.backdrop}" }
		val inset = ShadowPaint.of(short.byId.getValue("h3"), short, e.dpr)
		check("an inset shadow is only inset", inset?.hasInset == true && inset.hasOuter == false) { "$inset" }
		val rounded = ShadowPaint.of(short.byId.getValue("h4"), short, e.dpr)
		check("a rounded shadow has its radii and spread", rounded?.box?.radii == List(8) { false to 14.0 } && rounded.shadows.single().spread == 3.0) { "$rounded" }
		check("a box without box-shadow has none", ShadowPaint.of(short.byId.getValue("h5"), short, e.dpr) == null) { "" }
		val tall = e.assignments[1]
		check("the shadow follows the box into another assignment", ShadowPaint.of(tall.byId.getValue("h4"), tall, e.dpr) != rounded) { "" }
	}
	val err = try { StyleExport.decode(text.replace("\"dragonShadow.shadows\"", "\"dragonShadow.list\"").toByteArray()); null } catch (e: MarklessDecodeError) { e.message }
	check("style export refuses a box-shadow write with another key", err?.contains("dragonShadow.shadows") == true) { "error was: $err" }
}

// The demo apps' card shadow (--shadow: 0 1px 2px, 0 4px 14px) on notes' /new card at dpr 3, over the canvas and body's background.
private fun shadowStretches() {
	val card = listOf(Shadow(false, 0.0, 1.0, 2.0, 0.0, Rgba(0, 0, 0, 15)), Shadow(false, 0.0, 4.0, 14.0, 0.0, Rgba(0, 0, 0, 13)))
	val square = List(8) { 0.0 }
	val page = listOf(listOf(-1e7, -1e7, 1e7, 1e7) to square, listOf(0.0, 0.0, 1206.0, 2622.0) to square)
	fun plan(shadows: List<Shadow> = card, edges: List<Double> = listOf(60.0, 230.0, 1146.0, 2016.0), dpr: Double = 3.0, backdrop: List<Pair<List<Double>, List<Double>>> = page) =
		ShadowStretch.plan(edges, List(8) { 42.0 }, shadows, dpr, backdrop)
	val p = plan()
	// The pad each side: radius 42, offset 12, twice the 42 px blur, and 8; the small box is twice that plus the repeated px.
	check("a card shadow rasters a small box with the same corners", p?.edges == listOf(60.0, 230.0, 353.0, 523.0) && p.x == 206 && p.dx == 793 && p.y == 376 && p.dy == 1493) { "$p" }
	check("the backdrop's far edges move back with the box's", p?.backdrop == listOf(listOf(-1e7, -1e7, 1e7 - 793, 1e7 - 1493), listOf(0.0, 0.0, 413.0, 1129.0))) { "${p?.backdrop}" }
	check("Android's 2.625 puts the offsets on eighths, still exact", plan(edges = listOf(53.0, 201.0, 1027.0, 1771.0), dpr = 2.625) != null) { "" }
	fun with(edit: (Shadow) -> Shadow) = card.map(edit)
	check("a spread shadow is not stretched", plan(with { it.copy(spread = 2.0) }) == null) { "" }
	check("an unblurred shadow is not stretched", plan(with { it.copy(blur = 0.0) }) == null) { "" }
	check("an offset off the short binary fractions is not stretched", plan(with { it.copy(x = 0.1) }) == null) { "" }
	check("a box edge off the whole px is not stretched", plan(edges = listOf(60.0, 230.0, 1146.5, 2016.0)) == null) { "" }
	// A 1/256 px offset past 2^16 px needs more than a float's 24 bits; the bound keeps the pad's headroom too.
	check("a box past a float's 1/256 steps is not stretched", plan(with { it.copy(y = 1.0 / 256) }, edges = listOf(0.0, 0.0, 1000.0, 131072.0), dpr = 1.0) == null) { "" }
	check("a box whose pad reaches past them is not stretched", plan(edges = listOf(60.0, 30000.0, 1146.0, 32700.0)) == null) { "" }
	check("a box well below them is stretched", plan(edges = listOf(60.0, 20000.0, 1146.0, 22000.0)) != null) { "" }
	check("a blur far out of range is refused, not turned into a pad", plan(with { it.copy(blur = 1e20) }) == null && plan(with { it.copy(blur = 1073741824.0) }) == null) { "" }
	check("a radius far out of range is refused", ShadowStretch.plan(listOf(60.0, 230.0, 1146.0, 2016.0), List(8) { 1e20 }, card, 3.0, page) == null) { "" }
	check("an infinite edge is refused", plan(edges = listOf(60.0, 230.0, Double.POSITIVE_INFINITY, 2016.0)) == null) { "" }
	check("a box no larger than twice its corners is not stretched", plan(edges = listOf(60.0, 230.0, 340.0, 2016.0)) == null) { "" }
	check("a backdrop edge across the repeated column is not stretched", plan(backdrop = page + (listOf(500.0, 0.0, 1206.0, 2622.0) to square)) == null) { "" }
	check("a backdrop corner across the repeated column is not stretched", plan(backdrop = page + (listOf(0.0, 0.0, 1206.0, 2622.0) to List(8) { 900.0 })) == null) { "" }
	check("inset shadows are not in the outer layer", plan(card + Shadow(true, 0.0, 0.0, 0.0, 9.0, Rgba(0, 0, 0, 9))) != null) { "" }
	check("an inset-only list has no outer layer to stretch", plan(listOf(Shadow(true, 0.0, 1.0, 2.0, 0.0, Rgba(0, 0, 0, 9)))) == null) { "" }
	// A 3 x 3 layer at page px (10, 20) whose middle column and row repeat twice and once more.
	val small = ByteArray(36) { if (it % 4 == 0) (it / 4).toByte() else if (it % 4 == 3) -1 else 0 }
	val big = ShadowStretch(emptyList(), emptyList(), 11, 2, 21, 1).stretch(small, 10, 20, 3, 3)
	val firsts = (0 until big.size / 4).map { big[4 * it].toInt() }
	check("a small layer stretches by repeating its column and row", firsts == listOf(0, 1, 1, 1, 2, 3, 4, 4, 4, 5, 3, 4, 4, 4, 5, 6, 7, 7, 7, 8)) { "$firsts" }
}

private fun paddingBoxes() {
	val even = paddingBox(Edges(6.0, 6.0, 6.0, 6.0), List(8) { 16.0 })
	check("an even border insets the padding box and rounds it by the radius less the border", even == PaddingBox(6.0, 6.0, 6.0, 6.0, List(8) { 10.0 })) { "$even" }
	val uneven = paddingBox(Edges(2.0, 10.0, 2.0, 10.0), List(8) { 16.0 })
	check("an uneven border shapes each corner per axis", uneven.radii == listOf(6.0, 14.0, 6.0, 14.0, 6.0, 14.0, 6.0, 14.0)) { "${uneven.radii}" }
	val thick = paddingBox(Edges(4.0, 20.0, 30.0, 1.0), listOf(8.0, 8.0, 12.0, 12.0, 16.0, 16.0, 0.0, 0.0))
	check("an inner radius never goes below 0", thick.radii == listOf(7.0, 4.0, 0.0, 8.0, 0.0, 0.0, 0.0, 0.0) && thick.rounded) { "${thick.radii}" }
	val square = paddingBox(Edges(3.0, 3.0, 3.0, 3.0), null)
	check("a square box's padding box is square", !square.rounded && square.left == 3.0) { "$square" }
}

private fun textLines(fixtures: File) {
	val text = File(fixtures, "u17-borders-dashed.native-style.json").readText()
	val run = """{ "face": "sha256:ab", "size": 39.37, "glyphs": [65, 1501], "xs": [0, 26.048019409179688] }"""
	fun withLines(lines: String) = text.replace("\"text\": \"Borders\",", "\"text\": \"Borders\", \"lines\": $lines,")
	val good = withLines("""[{ "top": -0.1875, "baseline": 37.8125, "runs": [$run] }]""")
	check("the fixture gains lines", good != text) { "" }
	val decoded = runCatching { StyleExport.decode(good.toByteArray()) }
	check("decodes a text node's lines", decoded.isSuccess) { decoded.exceptionOrNull().toString() }
	decoded.getOrNull()?.let { e ->
		val lines = e.assignments[0].byId["h1:text0"]?.lines
		check("a line keeps Dragon's glyphs, xs and baseline", lines == listOf(TextLine(-0.1875, 37.8125, listOf(GlyphRun("sha256:ab", 39.37, listOf(65, 1501), listOf(0.0, 26.048019409179688)))))) { "$lines" }
		check("a text node without lines has none", e.assignments[0].byId["h2:text0"]?.lines == null) { "${e.assignments[0].byId["h2:text0"]?.lines}" }
	}
	fun refusesLines(name: String, changed: String, fragment: String) {
		val err = try { StyleExport.decode(changed.toByteArray()); null } catch (e: MarklessDecodeError) { e.message }
		check("style export refuses $name", err != null && err.contains(fragment)) { "error was: $err" }
	}
	refusesLines("lines that are not a list", withLines("{}"), "lines must be an array")
	refusesLines("a line with an unknown field", withLines("""[{ "top": 0, "baseline": 1, "runs": [], "width": 3 }]"""), "unknown field")
	refusesLines("a line without a baseline", withLines("""[{ "top": 0, "runs": [] }]"""), "baseline")
	refusesLines("a run with fewer xs than glyphs", withLines("""[{ "top": 0, "baseline": 1, "runs": [{ "face": "sha256:ab", "size": 10, "glyphs": [1, 2], "xs": [0] }] }]"""), "one x per glyph")
	refusesLines("an empty run", withLines("""[{ "top": 0, "baseline": 1, "runs": [{ "face": "sha256:ab", "size": 10, "glyphs": [], "xs": [] }] }]"""), "at least one glyph")
	refusesLines("a fractional glyph id", withLines("""[{ "top": 0, "baseline": 1, "runs": [{ "face": "sha256:ab", "size": 10, "glyphs": [1.5], "xs": [0] }] }]"""), "not a glyph id")
	refusesLines("a glyph id past 16 bits", withLines("""[{ "top": 0, "baseline": 1, "runs": [{ "face": "sha256:ab", "size": 10, "glyphs": [70000], "xs": [0] }] }]"""), "not a glyph id")
	refusesLines("a zero size", withLines("""[{ "top": 0, "baseline": 1, "runs": [{ "face": "sha256:ab", "size": 0, "glyphs": [1], "xs": [0] }] }]"""), "not a positive size")
	refusesLines("a run without a face", withLines("""[{ "top": 0, "baseline": 1, "runs": [{ "size": 10, "glyphs": [1], "xs": [0] }] }]"""), "face")
	refusesLines("lines on an element", text.replace("\"text\": null,", "\"text\": null, \"lines\": [],"), "only a framed text node has lines")
}

private fun systemFonts(fixtures: File) {
	val text = File(fixtures, "u17-borders-dashed.native-style.json").readText()
	val roboto = """{ "file": "Roboto-Regular.ttf", "index": 0, "axes": { "ital": 0, "wdth": 100, "wght": 700 }, "sha256": "9ca9" }"""
	fun withFaces(faces: String) = text.replaceFirst("\n \"fonts\": [", "\n \"systemFonts\": $faces,\n \"fonts\": [")
	val good = withFaces("""[{ "id": "system:system-ui:700", "ios": { "face": { "kind": "system", "weight": 0.4, "design": "default" } }, "android": $roboto }]""")
	check("the fixture gains system fonts", good != text) { "" }
	val decoded = runCatching { StyleExport.decode(good.toByteArray()) }
	check("decodes the system fonts", decoded.isSuccess) { decoded.exceptionOrNull().toString() }
	check("a system face keeps its file, index and axes", decoded.getOrNull()?.systemFaces == mapOf("system:system-ui:700" to SystemFace("Roboto-Regular.ttf", 0, mapOf("ital" to 0.0, "wdth" to 100.0, "wght" to 700.0)))) { "${decoded.getOrNull()?.systemFaces}" }
	check("an export without system fonts has none", StyleExport.decode(text.toByteArray()).systemFaces.isEmpty()) { "" }
	val withFallbacks = runCatching { StyleExport.decode(withFaces("""[{ "id": "system:fallback:a", "fallback": true, "ios": { "face": { "kind": "name", "postScriptName": "A" } } }, { "id": "system:fallback:b", "fallback": true, "android": $roboto }]""").toByteArray()).systemFaces.keys }
	check("another platform's fallback face is skipped", withFallbacks.getOrNull() == setOf("system:fallback:b")) { "${withFallbacks.exceptionOrNull() ?: withFallbacks.getOrNull()}" }
	fun refuses(name: String, faces: String, fragment: String) {
		val err = try { StyleExport.decode(withFaces(faces).toByteArray()); null } catch (e: MarklessDecodeError) { e.message }
		check("style export refuses $name", err != null && err.contains(fragment)) { "error was: $err" }
	}
	refuses("system fonts that are not a list", "{}", "systemFonts must be an array")
	refuses("a system face without an Android face", """[{ "id": "system:serif:400", "ios": {} }]""", "has no android face")
	refuses("a fallback that is not true", """[{ "id": "system:serif:400", "fallback": false, "ios": {} }]""", "fallback must be true")
	refuses("a system face id that is not one", """[{ "id": "sha256:ab", "android": $roboto }]""", "not a system face id")
	refuses("a system face listed twice", """[{ "id": "system:serif:400", "android": $roboto }, { "id": "system:serif:400", "android": $roboto }]""", "twice")
	refuses("a path for a file", """[{ "id": "system:serif:400", "android": { "file": "../etc/x.ttf", "index": 0, "axes": {}, "sha256": "a" } }]""", "not a file name")
	refuses("an unknown field", """[{ "id": "system:serif:400", "android": { "file": "a.ttf", "index": 0, "axes": {}, "sha256": "a", "weight": 4 } }]""", "unknown field")
	refuses("a fractional face index", """[{ "id": "system:serif:400", "android": { "file": "a.ttf", "index": 0.5, "axes": {}, "sha256": "a" } }]""", "not a face index")
	refuses("an axis tag that is not four letters", """[{ "id": "system:serif:400", "android": { "file": "a.ttf", "index": 0, "axes": { "weight": 4 }, "sha256": "a" } }]""", "four-letter axis tag")
}

private fun ops() {
	val payload = """{"version":"markless.native-view/0","component":"C","cells":[{"id":"n","name":"n","initial":0,"storage":{"key":"visits"}},{"id":"s","name":"s","initial":"a"}],"nodes":[{"kind":"element","id":"h0","element":"div","parent":null,"attributes":{"class":"x mk-1"}},{"kind":"text","id":"h0:text0","parent":"h0","parts":[{"cell":"n"},{"text":"/"},{"expr":{"template":["<",{"cell":"s"},">"]}}]},{"kind":"element","id":"h1","element":"button","parent":"h0"},{"kind":"element","id":"h2","element":"button","parent":"h0"}],"events":[{"host":"h1","event":"activate","handler":"t"},{"host":"h2","event":"activate","handler":"same"}],"handlers":[{"id":"t","ops":[{"op":"assign","cell":"n","value":{"binary":"+","left":{"unary":"+","value":{"cell":"n"}},"right":{"literal":1}}},{"op":"assign","cell":"s","value":{"binary":"+","left":{"cell":"s"},"right":{"cell":"n"}}}]},{"id":"same","ops":[{"op":"assign","cell":"s","value":{"cell":"s"}}]}]}"""
	val decoded = Payload.decode(payload.toByteArray())
	check("element attributes decode", (decoded.nodes[0] as Node.Element).attributes == mapOf("class" to "x mk-1")) { "${decoded.nodes[0]}" }
	val store = MemoryStore()
	val r = Runtime(decoded, store)
	check("initial template", r.text("h0:text0") == "0/<a>") { r.text("h0:text0") }
	val step = r.dispatch("h1", EventName.Activate).joinToString(",") { it.toJson() }
	check("each assign reads the values before it", step == """{"op":"text","node":"h0:text0","value":"1/<a1>"}""") { step }
	check("an assign that changes nothing journals nothing", r.dispatch("h2", EventName.Activate).isEmpty()) { "" }
	check("a storage cell writes its store", store.get("visits") == JsValue.Num(1.0)) { "${store.get("visits")}" }
	val again = Runtime(decoded, store)
	check("a storage cell reads its store at mount", again.text("h0:text0") == "1/<a>") { again.text("h0:text0") }
	val nulls = Runtime(Payload.decode("""{"version":"markless.native-view/0","component":"C","cells":[{"id":"n","name":"n","initial":null}],"nodes":[{"kind":"element","id":"h0","element":"p","parent":null},{"kind":"text","id":"h0:text0","parent":"h0","parts":[{"text":"a"},{"cell":"n"},{"expr":{"template":["<",{"cell":"n"},">"]}}]}],"events":[],"handlers":[]}""".toByteArray()))
	check("a null text part renders empty, a null inside a template reads null", nulls.text("h0:text0") == "a<null>") { nulls.text("h0:text0") }
	refuses("an unknown builtin", payload.replace("\"template\":[", "\"call\":\"eval\",\"arguments\":[{\"literal\":1}],\"x\":[").replace(",\"x\":[\"<\",{\"cell\":\"s\"},\">\"]", ""), "unknown call \"eval\"")
	refuses("an unknown binary operator", payload.replace("\"binary\":\"+\",\"left\":{\"unary\"", "\"binary\":\"**\",\"left\":{\"unary\""), "unknown binary \"**\"")
}

private fun jsOps() {
	fun n(x: Double) = JsValue.Num(x)
	fun str(x: String) = JsValue.Str(x)
	val cases = listOf(
		Js.binary("+", str("5"), n(1.0)) to str("51"), Js.binary("+", n(1.0), JsValue.Bool(true)) to n(2.0), Js.binary("+", JsValue.Null, str("x")) to str("nullx"),
		Js.binary("-", str("5"), n(2.0)) to n(3.0), Js.binary("<", str("10"), str("9")) to JsValue.Bool(true), Js.binary("<", str("10"), n(9.0)) to JsValue.Bool(false),
		Js.binary("<=", n(Double.NaN), n(1.0)) to JsValue.Bool(false), Js.binary(">=", JsValue.Null, n(0.0)) to JsValue.Bool(true), Js.binary("%", n(-5.0), n(3.0)) to n(-2.0),
		Js.call("Number", listOf(str(" 12 "))) to n(12.0), Js.call("Number", listOf(str("5x"))) to n(Double.NaN), Js.call("Number", listOf(str(""))) to n(0.0),
		Js.call("Number", listOf(str("0x1F"))) to n(31.0), Js.call("Number", listOf(str("-0x1F"))) to n(Double.NaN), Js.call("Number", listOf(str("1e3"))) to n(1000.0),
		Js.call("Number", listOf(str("1f"))) to n(Double.NaN), Js.call("Number", listOf(str(".5"))) to n(0.5), Js.call("Number", listOf(str("5."))) to n(5.0), Js.call("Number", listOf(str("-Infinity"))) to n(Double.NEGATIVE_INFINITY),
		Js.call("Math.round", listOf(n(-2.5))) to n(-2.0), Js.call("Math.round", listOf(n(2.5))) to n(3.0), Js.call("Math.round", listOf(n(0.49999999999999994))) to n(0.0),
		Js.call("Math.round", listOf(n(4503599627370497.0))) to n(4503599627370497.0), Js.call("Math.max", listOf()) to n(Double.NEGATIVE_INFINITY), Js.call("Math.max", listOf(n(1.0), n(Double.NaN))) to n(Double.NaN),
		Js.call("String", listOf()) to str(""), Js.call("Boolean", listOf(str("0"))) to JsValue.Bool(true), Js.call("Math.abs", listOf(str("-3"))) to n(3.0),
		Js.call("encodeURIComponent", listOf(str("mcp:one é/€ \uD83D\uDE00?#%"))) to str("mcp%3Aone%20%C3%A9%2F%E2%82%AC%20%F0%9F%98%80%3F%23%25"),
		Js.call("encodeURIComponent", listOf(str("-_.!~*'()AZaz09"))) to str("-_.!~*'()AZaz09"),
		Js.call("encodeURIComponent", listOf(n(1.5))) to str("1.5"), Js.call("encodeURIComponent", listOf(JsValue.Null)) to str("null"),
		Js.call("encodeURIComponent", listOf()) to str("undefined"),
	)
	for ((n2, pair) in cases.withIndex()) {
		val (got, want) = pair
		val same = if (got is JsValue.Num && want is JsValue.Num) got.value.equals(want.value) else got == want
		check("js op $n2", same) { "got $got, want $want" }
	}
	val negZero = Js.call("Math.min", listOf(n(0.0), n(-0.0))) as JsValue.Num
	check("Math.min(0, -0) is -0", 1 / negZero.value < 0) { "${negZero.value}" }
	val posZero = Js.call("Math.max", listOf(n(-0.0), n(0.0))) as JsValue.Num
	check("Math.max(-0, 0) is 0", 1 / posZero.value > 0) { "${posZero.value}" }
	check("round keeps -0 for -0.4", 1 / Js.round(-0.4) < 0) { "${Js.round(-0.4)}" }
	val lone = runCatching { Js.call("encodeURIComponent", listOf(str("a\uD800b"))) }.exceptionOrNull()
	check("encodeURIComponent of a lone surrogate is a URIError", lone?.message?.startsWith("URIError") == true) { "$lone" }
}

private fun attributeRule() {
	val t = JsValue.Bool(true); val f = JsValue.Bool(false)
	val cases = listOf(
		Triple("disabled", t, ""), Triple("disabled", f, null), Triple("aria-pressed", f, "false"), Triple("aria-pressed", t, "true"),
		Triple("aria-hidden", f, null), Triple("aria-hidden", t, "true"), Triple("data-on", t, "true"), Triple("data-on", f, null),
		Triple("draggable", f, "false"), Triple("spellcheck", t, "true"), Triple("title", JsValue.Num(2.0), "2"), Triple("title", JsValue.Str(""), ""),
	)
	for ((name, value, want) in cases) check("attribute $name=$value", AttributeValue.of(name, value) == want) { "got ${AttributeValue.of(name, value)}, want $want" }
	check("=== is false across types", !Js.strictEquals(JsValue.Num(1.0), JsValue.Str("1"))) { "" }
	check("=== holds 0 and -0 equal", Js.strictEquals(JsValue.Num(0.0), JsValue.Num(-0.0))) { "" }
	check("=== holds NaN unequal", !Js.strictEquals(JsValue.Num(Double.NaN), JsValue.Num(Double.NaN))) { "" }
}

private fun routes() {
	val r = dev.markless.mobile.core.Route("/[fruit]", listOf("fruit"))
	check("route matches one segment", r.match("/apple") == mapOf("fruit" to "apple")) { "${r.match("/apple")}" }
	check("route decodes a segment", r.match("/p%C3%A9ar") == mapOf("fruit" to "péar")) { "${r.match("/p%C3%A9ar")}" }
	check("route keeps a plus", r.match("/a+b") == mapOf("fruit" to "a+b")) { "${r.match("/a+b")}" }
	check("route refuses another depth", r.match("/a/b") == null && r.match("/") == null) { "" }
	for ((path, want) in listOf("/tag%3Aone" to "tag:one", "/left%2Fright" to "left/right", "/bad%zz" to "bad%zz", "/bad%E0%A4" to "bad%E0%A4", "/bad%" to "bad%", "/%EF%BC%90" to "\uFF10", "/%\uFF10\uFF10" to "%\uFF10\uFF10")) {
		check("route decodes $path as decodeURIComponent does", r.match(path) == mapOf("fruit" to want)) { "${r.match(path)}" }
	}
	check("a static segment matches decoded", dev.markless.mobile.core.Route("/about", emptyList()).match("/%61bout") == emptyMap<String, String>()) { "" }
	check("a static route matches itself", dev.markless.mobile.core.Route("/about", emptyList()).match("/about/") == emptyMap<String, String>()) { "" }
}

private fun arrays() {
	fun n(x: Double) = JsValue.Num(x)
	fun str(x: String) = JsValue.Str(x)
	fun arr(vararg v: JsValue) = JsValue.Arr(v.toMutableList())
	fun v(x: JsValue) = Js.Arg.Value(x)
	fun show(x: JsValue) = jsonValue(x)
	val a = arr(n(1.0), arr(n(2.0), JsValue.Null), str("x"))
	val cases = listOf(
		"String([1,[2,null],'x'])" to (JsString.of(a) to "1,2,,x"),
		"[1]+1" to (show(Js.binary("+", arr(n(1.0)), n(1.0))) to "\"11\""),
		"[]+[]" to (show(Js.binary("+", arr(), arr())) to "\"\""),
		"Number([5])" to (show(Js.call("Number", listOf(arr(n(5.0))))) to "5"),
		"Number({})" to (show(Js.call("Number", listOf(JsValue.Obj(LinkedHashMap())))) to "null"),
		"[2] < [10]" to (show(Js.binary("<", arr(n(2.0)), arr(n(10.0)))) to "false"),
		"[NaN].includes(NaN)" to (show(Js.method("includes", arr(n(Double.NaN)), listOf(v(n(Double.NaN))))) to "true"),
		"[NaN].indexOf(NaN)" to (show(Js.method("indexOf", arr(n(Double.NaN)), listOf(v(n(Double.NaN))))) to "-1"),
		"[1,2,3].slice(-2)" to (show(Js.method("slice", arr(n(1.0), n(2.0), n(3.0)), listOf(v(n(-2.0))))) to "[2,3]"),
		"[1,2,3].slice(2,1)" to (show(Js.method("slice", arr(n(1.0), n(2.0), n(3.0)), listOf(v(n(2.0)), v(n(1.0))))) to "[]"),
		"[1,null].join('-')" to (show(Js.method("join", arr(n(1.0), JsValue.Null), listOf(v(str("-"))))) to "\"1-\""),
		"[3,1,1].find(x => x === 1)" to (show(Js.method("find", arr(n(3.0), n(1.0), n(1.0)), listOf(Js.Arg.Callback { args -> JsValue.Bool(args[0] == n(1.0)) }))) to "1"),
		"[3,1].find((x, i) => i > 0)" to (show(Js.method("find", arr(n(3.0), n(1.0)), listOf(Js.Arg.Callback { args -> JsValue.Bool((args[1] as JsValue.Num).value > 0) }))) to "1"),
		"[3].find(() => false)" to (show(Js.method("find", arr(n(3.0)), listOf(Js.Arg.Callback { JsValue.Bool(false) }))) to "null"),
		"[1].concat(2,[3,[4]])" to (show(Js.method("concat", arr(n(1.0)), listOf(v(n(2.0)), v(arr(n(3.0), arr(n(4.0))))))) to "[1,2,3,[4]]"),
		"map with index" to (show(Js.method("map", arr(str("a"), str("b")), listOf(Js.Arg.Callback { (item, i) -> Js.binary("+", item, i) }))) to "[\"a0\",\"b1\"]"),
		"'abc'.slice(-2)" to (show(Js.method("slice", str("abc"), listOf(v(n(-2.0))))) to "\"bc\""),
		"'abc'.includes('')" to (show(Js.method("includes", str("abc"), listOf(v(str(""))))) to "true"),
		"'  a '.trim()" to (show(Js.method("trim", str("\u00a0 a \n"), listOf())) to "\"a\""),
		"'ß'.toUpperCase()" to (show(Js.method("toUpperCase", str("ß"), listOf())) to "\"SS\""),
		"'a'.concat(1,null)" to (show(Js.method("concat", str("a"), listOf(v(n(1.0)), v(JsValue.Null)))) to "\"a1null\""),
	)
	for ((name, pair) in cases) check(name, pair.first == pair.second) { "got ${pair.first}, want ${pair.second}" }
	val fresh = arr(n(1.0), n(2.0))
	check("reverse is in place and returns its array", Js.method("reverse", fresh, listOf()) === fresh && show(fresh) == "[2,1]") { show(fresh) }
	check("arrays compare by identity", !Js.strictEquals(arr(), arr()) && Js.strictEquals(fresh, fresh)) { "" }
	val err = runCatching { Js.method("toUpperCase", arr(), listOf()) }.exceptionOrNull()?.message
	check("a method the target lacks is an error", err == ".toUpperCase() of a array") { "$err" }
}

/** The S5 rung's app style: body's background, light and dark, is each assignment's canvas. */
private fun appCanvas(fixtures: File) {
	val bytes = File(fixtures, "s5-page-canvas.native-app-style.json").readBytes()
	val decoded = runCatching { StyleExport.decodeApp(bytes) }
	check("decodes the S5 app style", decoded.isSuccess) { decoded.exceptionOrNull().toString() }
	val routes = decoded.getOrNull() ?: return
	val paper = Rgba(244, 239, 230, 255)
	val night = Rgba(29, 27, 22, 255)
	for (pattern in listOf("/", "/notes")) {
		val style = routes.getValue(pattern)
		check("$pattern has a light and a dark assignment", style.assignments.size == 2) { "${style.assignments.size}" }
		for (a in style.assignments) {
			val dark = a.values[BAND_KEY] == JsValue.Num(1.0)
			check("$pattern's ${if (dark) "dark" else "light"} canvas", a.canvas == (if (dark) night else paper)) { "${a.canvas}" }
		}
	}
	val text = canonical(Json.parse(bytes))
	val changed = text.replace("\"canvas\":{\"r\":244,\"g\":239,\"b\":230,\"alpha\":255}", "\"canvas\":{\"r\":244,\"g\":239,\"b\":230,\"alpha\":128}")
	check("the translucent edit applied", changed != text) { "" }
	val err = try { StyleExport.decodeApp(changed.toByteArray()); null } catch (e: MarklessDecodeError) { e.message }
	check("app style refuses a translucent canvas", err != null && err.contains("canvas is not opaque")) { "error was: $err" }
}

private fun appStyle(fixtures: File) {
	val bytes = File(fixtures, "s3-app.native-app-style.json").readBytes()
	val decoded = runCatching { StyleExport.decodeApp(bytes) }
	check("decodes the S3 app style", decoded.isSuccess) { decoded.exceptionOrNull().toString() }
	val routes = decoded.getOrNull() ?: return
	check("app style routes", routes.keys == setOf("/", "/settings", "/help")) { "${routes.keys}" }
	var decodes = 0
	var waited = 0
	val lazy = AppStyle(routes.keys, { decodes++; routes[it] }, { waited++ })
	lazy.ahead("/settings")
	lazy.ahead("/settings")
	lazy.ahead("/nowhere")
	check("a route decoded ahead is decoded once and no screen waited for it", lazy.route("/settings") === routes["/settings"] && decodes == 1 && waited == 0) { "decodes $decodes, waited $waited" }
	check("a route not decoded ahead is decoded when a screen asks", lazy.route("/help") === routes["/help"] && decodes == 2 && waited == 1) { "decodes $decodes, waited $waited" }
	val raw = Json.parse(bytes).obj("root").getValue("targets").obj("targets").getValue("android").obj("android")
	val lists = raw.getValue("writes").arr("writes")
	val settingsRaw = raw.getValue("routes").arr("routes").map { it.obj("route") }.single { it.getValue("pattern") == Json.Str("/settings") }
	val rawNodes = settingsRaw.getValue("assignments").arr("a")[0].obj("a0").getValue("nodes").arr("nodes").map { it.obj("node") }
	val settings = routes.getValue("/settings")
	for (n in rawNodes) {
		val id = n.getValue("id").str("id")
		val listed = lists[n.getValue("writes").num("writes").toInt()].arr("list").map { it.obj("w").getValue("kind").str("kind") }
		val expanded = settings.assignments[0].byId.getValue(id).writes.map { it::class.simpleName }
		check("$id's write index expands to the list it names", listed.size == expanded.size) { "$listed vs $expanded" }
	}
	check("the settings page has a band state", settings.bandState >= 0 && settings.bands != null) { "${settings.states}" }
	val cells = listOf("state:on")
	val light = settings.start(cells, { JsValue.Bool(false) }, dark = false)
	val dark = settings.start(cells, { JsValue.Bool(false) }, dark = true)
	check("light picks band 0", settings.assignments[light].values["@env#band"] == JsValue.Num(0.0)) { "${settings.assignments[light].values}" }
	check("dark picks band 1", settings.assignments[dark].values["@env#band"] == JsValue.Num(1.0) && settings.assignments[dark].values["state:on"] == JsValue.Bool(false)) { "${settings.assignments[dark].values}" }
	val onLight = settings.next(light, settings.stateFor("state:on"), JsValue.Bool(true))
	val onDark = settings.next(onLight, settings.bandState, JsValue.Num(1.0))
	check("next over the band keeps the cell", settings.assignments[onDark].values == mapOf("state:on" to JsValue.Bool(true), "@env#band" to JsValue.Num(1.0))) { "${settings.assignments[onDark].values}" }
	check("the dark band paints the page dark", settings.assignments[onDark].byId.getValue("h0").writes != settings.assignments[onLight].byId.getValue("h0").writes) { "" }
	check("a page without @media has no band state", routes.getValue("/").bandState == -1 && routes.getValue("/").start(emptyList(), { JsValue.Null }, true) == routes.getValue("/").initial) { "" }
	val text = canonical(Json.parse(bytes))
	fun refusesApp(name: String, changed: String, fragment: String) {
		check("$name: the edit applied", changed != text) { "" }
		val err = try { StyleExport.decodeApp(changed.toByteArray()); null } catch (e: MarklessDecodeError) { e.message }
		check("app style refuses $name", err != null && err.contains(fragment)) { "error was: $err" }
	}
	// The fixture may be compact or formatted: each edit allows whitespace after a colon.
	val widthBands = Bands(listOf(BandAtom("width", "none", listOf(BandComparison("ge", 600.0, 0.0, 0.0)))), listOf(listOf(false), listOf(true)))
	val byScheme = runCatching { widthBands.band(dark = false) }.exceptionOrNull()
	check("a width band needs the page's size", byScheme is MarklessDecodeError && byScheme.message!!.contains("needs the page's size")) { "error was: $byScheme" }
	val bySize = runCatching { widthBands.band(dark = false, widthPx = 1080.0, heightPx = 2203.0, scale = 2.625) }.exceptionOrNull()
	check("a width band needs Dragon's lookup, which the JVM test does not link", Bands.library == null && bySize is MarklessDecodeError && bySize.message!!.contains("needs Dragon's band lookup")) { "error was: $bySize" }
	refusesApp("an unknown version", text.replace("markless.native-app-style/0", "markless.native-app-style/9"), "unknown app style version")
	refusesApp("slots on a route without a plan", text.replace("\"pattern\":", "\"slots\":[{\"id\":\"slot:h0#0\",\"initial\":25}],\"pattern\":"), "has slots but no layout plan")
	refusesApp("a write index out of range", text.replace(Regex("\"writes\":\\s*\\d+(\\s*)}"), "\"writes\":99999$1}"), "not an index of the app's write lists")
	refusesApp("an unknown route field", text.replace(Regex("\"pattern\":\\s*\"/help\""), "\"pattern\":\"/help\",\"extra\":1"), "unknown field \"extra\"")
	// Each assignment given one interaction state with its own values: a state is laid out when shown, never as a band twin.
	val staged = Json.parse(bytes) as Json.Obj
	val stagedTarget = ((staged.fields.getValue("targets") as Json.Obj).fields.getValue("android") as Json.Obj)
	for (route in (stagedTarget.fields.getValue("routes") as Json.Arr).items) {
		val r = (route as Json.Obj).fields
		val match = Json.Obj(linkedMapOf<String, Json>("active" to Json.Arr(emptyList()), "focus" to Json.Null, "hover" to Json.Arr(emptyList())))
		r["interaction"] = Json.Obj(linkedMapOf<String, Json>("levels" to Json.Arr((r.getValue("assignments") as Json.Arr).items.map { a ->
			Json.Obj(linkedMapOf<String, Json>("tables" to Json.Obj(linkedMapOf()), "addresses" to Json.Arr(emptyList()), "states" to Json.Arr(listOf(a)), "matches" to Json.Arr(listOf(match))))
		})))
	}
	val withStates = StyleExport.decodeApp(canonical(staged).toByteArray()).getValue("/settings")
	val twins = withStates.bandTwins(withStates.initial)
	check("an assignment's band twins are assignments, not its interaction states", withStates.assignments.size == 2 * withStates.next.size && twins.size == 2 && withStates.initial in twins && twins.all { it < withStates.next.size }) { "$twins of ${withStates.assignments.size}" }
	val pressed = withStates.interaction[withStates.initial].entries.single()
	check("a shown interaction state is laid out beside its assignment's band twins", withStates.bandTwins(pressed) == twins + pressed) { "${withStates.bandTwins(pressed)}" }
	// The same style with every node moved into the target's pool, each assignment naming its nodes by index.
	val pooledRoot = Json.parse(bytes) as Json.Obj
	val target = ((pooledRoot.fields.getValue("targets") as Json.Obj).fields.getValue("android") as Json.Obj).fields
	val pool = ArrayList<Json>()
	fun pooled(j: Json): Json = when (j) {
		is Json.Obj -> Json.Obj(LinkedHashMap(j.fields.mapValues { (k, v) -> if (k == "nodes" && v is Json.Arr) Json.Arr(v.items.map { n -> Json.Num(pool.size.toDouble()).also { pool.add(n) } }) else pooled(v) }))
		is Json.Arr -> Json.Arr(j.items.map(::pooled))
		else -> j
	}
	target["routes"] = pooled(target.getValue("routes"))
	target["nodes"] = Json.Arr(pool)
	val pooledText = canonical(pooledRoot)
	val fromPool = runCatching { StyleExport.decodeApp(pooledText.toByteArray()) }
	check("a target's node pool decodes to the nodes it replaces", fromPool.getOrNull()?.let { p -> p.keys == routes.keys && routes.all { (k, s) -> p.getValue(k).assignments.map { it.nodes } == s.assignments.map { it.nodes } } } == true) { fromPool.exceptionOrNull().toString() }
	refusesApp("a node index out of range", pooledText.replace("\"nodes\":[0,", "\"nodes\":[99999,"), "not an index of the app's nodes")
}

/** A system sheet's styled content: its own layout per resting height, and state that reaches it. */
private fun sheetStyles(fixtures: File) {
	val sheet = "sheet:component-edge:0"
	val z3 = runCatching { StyleExport.decodeApp(File(fixtures, "z3-sheet-size.native-app-style.json").readBytes()).getValue("/") }
	check("decodes Z3's app style with its sheet", z3.isSuccess) { z3.exceptionOrNull().toString() }
	val page = z3.getOrNull() ?: return
	val heights = runCatching { page.sheetHeights(sheet, listOf(0.5, 1.0)) }
	check("Z3's sheet has a layout per resting height", heights.getOrNull()?.size == 2) { heights.exceptionOrNull().toString() }
	val (half, full) = heights.getOrNull() ?: return
	check("half height is laid out in the measured 411 x 371 dp", Math.abs(half.viewportWidth - 411.43) < 1 && Math.abs(half.viewportHeight - 371.43) < 1) { "${half.viewportWidth}x${half.viewportHeight}" }
	check("full height is laid out in the measured 411 x 790 dp", Math.abs(full.viewportWidth - 411.43) < 1 && Math.abs(full.viewportHeight - 790.48) < 1) { "${full.viewportWidth}x${full.viewportHeight}" }
	check("the page's export holds no sheet content", page.assignments.all { a -> a.byId["h9"] == null && a.byId[sheet] == null }) { "" }
	val footer = { st: StyleExport -> st.assignments[st.start(emptyList(), { JsValue.Null }, false, everyCell = false)].byId.getValue("h9").frame }
	check("the footer sits lower at full height than at half", (footer(full)?.y ?: 0.0) > (footer(half)?.y ?: 0.0)) { "${footer(half)} vs ${footer(full)}" }
	val refused = try { page.sheetHeights(sheet, listOf(1.0)); null } catch (e: MarklessDecodeError) { e.message }
	check("a sheet resting elsewhere than its layouts is refused", refused?.contains("rests at [1.0]") == true) { "$refused" }
	val missing = try { page.copy(sheets = emptyMap()).sheetHeights(sheet, listOf(0.5, 1.0)); null } catch (e: MarklessDecodeError) { e.message }
	check("a styled page with an unstyled sheet is refused by name", missing?.contains("no styles for the content of system sheet \"$sheet\"") == true) { "$missing" }

	val z5 = StyleExport.decodeApp(File(fixtures, "z5-sheet-state-style.native-app-style.json").readBytes()).getValue("/")
	val options = z5.sheetHeights(sheet, listOf(1.0)).single()
	val cells = listOf("state:express")
	val off = options.start(cells, { JsValue.Bool(false) }, false, everyCell = false)
	val on = options.next(off, options.stateFor("state:express"), JsValue.Bool(true))
	val fill = { a: Int -> options.assignments[a].byId.getValue("h4").writes.filterIsInstance<StyleWrite.BackgroundColor>().singleOrNull()?.color }
	check("express on paints the toggle teal", fill(on) == Rgba(42, 157, 143, 255) && fill(off) == Rgba(255, 255, 255, 255)) { "${fill(off)} -> ${fill(on)}" }
	check("a sheet's export lists only the cells its content reads", z3.getOrThrow().sheetHeights(sheet, listOf(0.5, 1.0)).all { it.states.isEmpty() } && options.stateOrNone("state:choosing") == -1) { "" }
}

/** The scroll-into-view vectors (`conformance/scroll/`), which ladder-web checks against Chrome. */
private fun scrollVectors(dir: File) {
	val file = File(dir, "scroll/scroll-into-view.json")
	val root = Json.parse(file.readBytes()).obj("scroll vectors")
	check("scroll vectors version", root.field("version", "scroll").str("version") == "markless.native-scroll/0") { "" }
	val rect = { v: Json -> v.obj("rect").let { ScrollRect(it.field("x", "rect").num("x"), it.field("y", "rect").num("y"), it.field("width", "rect").num("width"), it.field("height", "rect").num("height")) } }
	val cases = root.field("cases", "scroll").arr("cases")
	check("scroll vectors have cases", cases.isNotEmpty()) { "" }
	for (c in cases) {
		val o = c.obj("case")
		val name = o.field("name", "case").str("name")
		val chain = o.field("chain", name).arr("chain").map { b ->
			val box = b.obj("box")
			val offset = box.field("offset", name).obj("offset")
			val range = box.field("range", name).obj("range")
			ScrollBox(rect(box.field("port", name)), offset.field("x", name).num("x"), offset.field("y", name).num("y"), ScrollRange(range.field("minX", name).num("minX"), range.field("maxX", name).num("maxX"), range.field("minY", name).num("minY"), range.field("maxY", name).num("maxY")))
		}
		val align = o.field("align", name).obj("align")
		val got = scrollIntoView(chain, rect(o.field("target", name)), ScrollAlignment(ScrollAlign.of(align.field("block", name).str("block")), ScrollAlign.of(align.field("inline", name).str("inline"))))
		val want = o.field("offsets", name).arr("offsets").map { it.obj("offset").let { p -> p.field("x", name).num("x") to p.field("y", name).num("y") } }
		check("scroll: $name", got == want) { "$got, expected $want" }
	}
}

private fun overlays() {
	val payload = """{"version":"markless.native-view/0","component":"C","cells":[{"id":"open","name":"open","initial":true},{"id":"r","name":"r","initial":""}],"nodes":[{"kind":"element","id":"h0","element":"div","parent":null},{"kind":"element","id":"h1","element":"div","parent":"h0","attributes":{"overlay":""},"bindings":[{"attribute":"hidden","value":{"unary":"!","value":{"cell":"open"}}}]},{"kind":"element","id":"h2","element":"button","parent":"h0"},{"kind":"text","id":"h0:text0","parent":"h0","parts":[{"cell":"r"}]}],"events":[{"host":"h1","event":"dismiss","handler":"d"},{"host":"h2","event":"activate","handler":"a"}],"handlers":[{"id":"d","ops":[{"op":"assign","cell":"r","value":{"template":[{"event":"reason"}," ",{"event":"pressTarget"}]}},{"op":"assign","cell":"open","value":{"literal":false}},{"op":"command","node":{"focusOrigin":{"literal":"h1"}},"command":"focus"}]},{"id":"a","ops":[{"op":"assign","cell":"r","value":{"event":"target"}}]}]}"""
	val r = Runtime(Payload.decode(payload.toByteArray()))
	check("an overlay shown at mount is enlisted", r.overlays() == listOf("h1" to false) && r.focused() == null) { "${r.overlays()} ${r.focused()}" }
	val outside = r.dispatch("h2", EventName.PointerDown).joinToString(",") { it.toJson() }
	check("a press outside dismisses the topmost overlay; focus on the body moves nothing", outside == """{"op":"attribute","node":"h1","name":"hidden","value":""},{"op":"text","node":"h0:text0","value":"outside-press h2"},{"op":"overlay","node":"h1","open":false,"modal":false}""") { outside }
	check("a released overlay leaves the stack", r.overlays().isEmpty()) { "${r.overlays()}" }
	val err = runCatching { r.dispatch("h2", EventName.Activate) }.exceptionOrNull()?.message
	check("an event field the event lacks is an error", err == "the event's target read where the event has none") { "$err" }
	check("a press focuses its control", r.focused() == "h2") { "${r.focused()}" }
	refuses("focused other than true", payload.replace("{\"focusOrigin\":{\"literal\":\"h1\"}}", "{\"focused\":false}"), "focused must be true")
}

/** A page text whose current string is not the one laid out goes to the live layout as `texts`, beside no rows. */
private fun planTexts() {
	fun hex(v: Double) = "\"${java.lang.Long.toHexString(v.toRawBits()).padStart(16, '0')}\""
	val export = """{"schema":"dragon.native-style-export/1","targets":{"android":{"backend":"android-views","viewport":{"width":100,"height":100},"dpr":2,"states":[],"initial":0,"next":[[]],"assignments":[{"values":{},"nodes":[{"id":"h0","parent":null,"kind":"element","frame":{"x":0,"y":0,"width":10,"height":10},"writes":[]},{"id":"h0:text0","parent":"h0","kind":"text","text":"Home","frame":{"x":0,"y":0,"width":10,"height":10},"writes":[]}]}],"plan":{"version":"dragon.markless-plan/1"}}}}"""
	val style = StyleExport.decode(export.toByteArray())
	fun answer(height: Double): String {
		val zero = hex(0.0)
		val box = "[$zero,$zero,${hex(10.0)},${hex(height)}]"
		return """["ok",[$zero,$zero,$zero,$zero],[["h0",$box,null,null,null,null],["h0:text0",$box,null,null,null,null]]]"""
	}
	var live: String? = null
	val laid = style.laidOut(100.0, 100.0, 2.0, { _, _ -> answer(10.0) }, rowsLayout = { _, line -> live = line; answer(30.0) }, texts = mapOf("h0:text0" to "Home and the garden shed"))
	check("a changed page text goes to the live layout beside no rows", live?.endsWith(""","rows":[],"texts":[["h0:text0","Home and the garden shed"]],"sticky":true,"textAreas":true}""") == true) { "$live" }
	check("the live layout's boxes are the page's", laid.assignments[0].byId.getValue("h0").frame?.height == 30.0) { "${laid.assignments[0].byId.getValue("h0").frame}" }
	// The host draws a text's lines only while its string is the one they were laid out for; the re-laid box carries it (checkpoint H9).
	check("a re-laid text carries the string its lines are for", laid.assignments[0].byId.getValue("h0:text0").text == "Home and the garden shed") { "${laid.assignments[0].byId.getValue("h0:text0").text}" }
	var replayed: String? = null
	style.laidOut(100.0, 100.0, 2.0, { _, line -> replayed = line; answer(10.0) }, rowsLayout = { _, _ -> throw AssertionError("used the live layout") }, texts = mapOf("h0:text0" to "Home"))
	check("a page text at its laid-out string keeps the recorded layout", replayed != null && "texts" !in replayed!!) { "$replayed" }
}

/**
 * The app's cookie jar as a browser keeps one: a response's cookies go back to its origin and a WebSocket address on the same
 * host, each `Set-Cookie` line is kept, `Max-Age=0` deletes, and a cookie with an expiry outlives the jar where a session one does not.
 */
private fun cookieJar() {
	val file = java.io.File.createTempFile("markless-cookies", null).also { it.delete() }
	try {
		val jar = CookieJar(file)
		val site = java.net.URI("http://127.0.0.1:28761/j71/login")
		check("a jar starts empty", jar.header(site) == null) { "${jar.header(site)}" }
		jar.keep(site, mapOf("set-cookie" to listOf("session=j71; Path=/; HttpOnly", "theme=dark; Path=/; Max-Age=3600")))
		val sent = jar.header(java.net.URI("http://127.0.0.1:28761/j71/me"))?.split("; ")?.sorted()
		check("both Set-Cookie lines are kept and sent back", sent == listOf("session=j71", "theme=dark")) { "$sent" }
		val socket = jar.header(java.net.URI("ws://127.0.0.1:28761/j71"))?.split("; ")?.sorted()
		check("a WebSocket address on the same host gets the cookies", socket == listOf("session=j71", "theme=dark")) { "$socket" }
		check("another host gets none", jar.header(java.net.URI("http://localhost:28761/j71/me")) == null) { "${jar.header(java.net.URI("http://localhost:28761/j71/me"))}" }
		val later = CookieJar(file).header(java.net.URI("http://127.0.0.1:28761/j71/me"))
		check("a cookie with an expiry outlives the jar, a session cookie does not", later == "theme=dark") { "$later" }
		jar.keep(site, mapOf("Set-Cookie" to listOf("session=; Path=/; Max-Age=0")))
		check("Max-Age=0 deletes the cookie", jar.header(java.net.URI("http://127.0.0.1:28761/j71/me")) == "theme=dark") { "${jar.header(java.net.URI("http://127.0.0.1:28761/j71/me"))}" }
	} finally {
		file.delete()
	}
}

/** A row's text its item empties has no box, as on the web: Dragon's layout gives it none, and the row's other boxes keep theirs. */
private fun emptyRowText() {
	fun hex(v: Double) = "\"${java.lang.Long.toHexString(v.toRawBits()).padStart(16, '0')}\""
	val frame = "{\"x\":0,\"y\":0,\"width\":10,\"height\":10}"
	val export = """{"schema":"dragon.native-style-export/1","targets":{"android":{"backend":"android-views","viewport":{"width":100,"height":100},"dpr":2,"states":[],"initial":0,"next":[[]],"assignments":[{"values":{},"nodes":[{"id":"h0","parent":null,"kind":"element","frame":$frame,"writes":[]},{"id":"h1","parent":"h0","kind":"element","frame":$frame,"writes":[]},{"id":"h1:text0","parent":"h1","kind":"text","text":"x","frame":$frame,"writes":[]}]}],"plan":{"version":"dragon.markless-plan/1"},"planRepeats":[{"id":"repeat:0","parent":"h0","template":["h1"]}]}}}"""
	val style = StyleExport.decode(export.toByteArray())
	val zero = hex(0.0)
	val box = "[$zero,$zero,${hex(10.0)},${hex(10.0)}]"
	val answer = """["ok",[$zero,$zero,$zero,$zero],[["h0",$box,null,null,null,null],["h1@a",$box,null,null,null,null],["h1@b",$box,null,null,null,null],["h1:text0@b",$box,null,null,null,null]]]"""
	val rows = { _: Int -> mapOf("repeat:0" to listOf(LaidOutRow("a", 0, mapOf("h1:text0" to "")), LaidOutRow("b", 0, mapOf("h1:text0" to "Milk")))) }
	val laid = runCatching { style.laidOut(100.0, 100.0, 2.0, { _, _ -> answer }, rows = rows, rowsLayout = { _, _ -> answer }) }
	check("a row whose text its item empties lays out", laid.isSuccess) { laid.exceptionOrNull().toString() }
	val nodes = laid.getOrNull()?.assignments?.get(0)?.byId ?: return
	check("a row's emptied text has no box", nodes["h1:text0@a"]?.frame == null && nodes["h1@a"]?.frame != null) { "${nodes["h1:text0@a"]}" }
	check("a row's text with a string keeps its box", nodes["h1:text0@b"]?.frame != null && nodes["h1:text0@b"]?.text == "Milk") { "${nodes["h1:text0@b"]}" }
}

/**
 * A list inside a list's row (Dragon's `in`): the rows line sends the inner list once per outer row, hung from that row's copy of
 * its parent, empty rows included; its copies are `<id>@<outer>@<inner>`, hung from the outer row's copy of the parent.
 */
private fun innerListRows() {
	fun hex(v: Double) = "\"${java.lang.Long.toHexString(v.toRawBits()).padStart(16, '0')}\""
	val frame = "{\"x\":0,\"y\":0,\"width\":10,\"height\":10}"
	fun node(id: String, parent: String?) = """{"id":"$id","parent":${parent?.let { "\"$it\"" } ?: "null"},"kind":"element","frame":$frame,"writes":[]}"""
	val nodes = listOf(node("h0", null), node("h1", "h0"), node("h2", "h1"), node("h3", "h2")).joinToString(",")
	val export = """{"schema":"dragon.native-style-export/1","targets":{"android":{"backend":"android-views","viewport":{"width":100,"height":100},"dpr":2,"states":[],"initial":0,"next":[[]],"assignments":[{"values":{},"nodes":[$nodes]}],"plan":{"version":"dragon.markless-plan/1"},"planRepeats":[{"id":"repeat:0","parent":"h0","template":["h1"]},{"id":"repeat:1","parent":"h2","template":["h3"],"in":"repeat:0"}]}}}"""
	val style = StyleExport.decode(export.toByteArray())
	check("an inner list names its outer list", style.planRepeats.map { it.within } == listOf(null, "repeat:0")) { "${style.planRepeats}" }
	val zero = hex(0.0)
	val box = "[$zero,$zero,${hex(10.0)},${hex(10.0)}]"
	val laidBoxes = listOf("h0", "h1@a", "h2@a", "h3@a@x", "h3@a@y", "h1@b", "h2@b").joinToString(",") { "[\"$it\",$box,null,null,null,null]" }
	val answer = """["ok",[$zero,$zero,$zero,$zero],[$laidBoxes]]"""
	val rows = { _: Int ->
		mapOf(
			"repeat:0" to listOf(LaidOutRow("a", 0, emptyMap()), LaidOutRow("b", 0, emptyMap())),
			"repeat:1@a" to listOf(LaidOutRow("x", 0, emptyMap()), LaidOutRow("y", 0, emptyMap())),
			"repeat:1@b" to emptyList(),
		)
	}
	var line: String? = null
	val laid = runCatching { style.laidOut(100.0, 100.0, 2.0, { _, _ -> answer }, rows = rows, rowsLayout = { _, sent -> line = sent; answer }) }
	check("a page with an inner list lays out", laid.isSuccess) { laid.exceptionOrNull().toString() }
	val lists = line?.let { Json.parse(it) }?.let { (it as Json.Obj).fields["rows"] as? Json.Arr }?.items?.map { it as Json.Obj } ?: emptyList()
	check("the inner list goes once per outer row, hung from that row's copy of its parent", lists.map { (it.fields["parent"] as? Json.Str)?.value } == listOf("h0", "h2@a", "h2@b")) { "$line" }
	check("each copy of the inner list sends its own rows, none for an outer row without any", lists.map { l -> (l.fields["rows"] as Json.Arr).items.map { ((it as Json.Obj).fields["key"] as Json.Str).value } } == listOf(listOf("a", "b"), listOf("x", "y"), emptyList())) { "$line" }
	val byId = laid.getOrNull()?.assignments?.get(0)?.byId ?: return
	check("an inner row's copy hangs from the outer row's copy of its list's parent", byId["h3@a@x"]?.parent == "h2@a" && byId["h2@a"]?.parent == "h1@a" && byId["h1@b"]?.parent == "h0") { "${byId["h3@a@x"]} ${byId["h2@a"]}" }
	check("an outer row without inner rows has no inner copies", byId["h3@b@x"] == null) { "${byId.keys}" }
}

/** A page shaped like the notes note page: Dragon keeps the whole plan, sent once, and a layout's line names only the assignment it lays out. */
private fun planPerAssignment() {
	val assignmentCount = 16
	val statesEach = 64
	val node = """{"id":"h0","parent":null,"kind":"element","frame":null,"writes":[]}"""
	fun assignment(a: Int) = """{"values":{"c":$a},"nodes":[$node]}"""
	val next = (0 until assignmentCount).joinToString(",") { "[[${(0 until assignmentCount).joinToString(",")}]]" }
	val levels = (0 until assignmentCount).joinToString(",") { a ->
		"""{"tables":{},"addresses":[],"states":[${(0 until statesEach).joinToString(",") { assignment(a) }}],"matches":[${(0 until statesEach).joinToString(",") { """{"active":[],"focus":null,"hover":[]}""" }}]}"""
	}
	val entries = assignmentCount * (1 + statesEach)
	// Each plan assignment about the size of the notes page's, named by its entry.
	val planAssignments = (0 until entries).joinToString(",") { k -> """{"variant":0,"entry":$k,"dashed":"${"x".repeat(2400)}"}""" }
	val export = """{"schema":"dragon.native-style-export/1","targets":{"android":{"backend":"android-views","viewport":{"width":100,"height":100},"dpr":2,"states":[{"key":"c","domain":[${(0 until assignmentCount).joinToString(",")}]}],"initial":0,"next":[$next],"assignments":[${(0 until assignmentCount).joinToString(",") { assignment(it) }}],"interaction":{"levels":[$levels]},"plan":{"version":"dragon.markless-plan/1","assignments":[$planAssignments]}}}}"""
	val style = StyleExport.decode(export.toByteArray())
	val zero = "\"${"0".repeat(16)}\""
	val pressed = style.interaction[3].entries[40]
	var line: String? = null
	var given: LayoutPlan? = null
	style.laidOut(100.0, 100.0, 2.0, { p, l -> given = p; line = l; """["ok",[$zero,$zero,$zero,$zero],[]]""" }, entries = setOf(pressed))
	val sent = (Json.parse(line!!) as Json.Obj).fields
	check("a layout's line holds no plan: Dragon keeps the one it was sent once", "plan" !in sent && given === style.plan) { sent.keys.toString() }
	check("the plan sent once holds every assignment", Json.parse(style.plan!!.whole).obj("plan").field("assignments", "plan").arr("assignments").size == entries) { "" }
	val plan = laidPlan(style.plan!!, sent).obj("plan").field("assignments", "plan").arr("plan.assignments")
	check("a layout names only the assignment it lays out, as assignment 0", sent["entries"] == Json.Arr(listOf(Json.Num(pressed.toDouble()))) && plan.size == 1 && (plan[0] as Json.Obj).fields["entry"] == Json.Num(pressed.toDouble()) && sent["assignment"] == Json.Num(0.0)) { "${plan.size} of $entries assignments, assignment ${sent["assignment"]}" }
	check("a layout's line is small, not the whole plan's size", line!!.length < 4000) { "${line!!.length} chars" }

	// Alike interaction states share a plan entry (a level's planAssignments): the plan sent once holds each entry once, as the
	// export has it, and a state's line names the entry it shares, which reads the plan its own line used to carry.
	val shared = 2
	val sharedLevels = (0 until assignmentCount).joinToString(",") { a ->
		"""{"tables":{},"addresses":[],"states":[${(0 until statesEach).joinToString(",") { assignment(a) }}],"matches":[${(0 until statesEach).joinToString(",") { """{"active":[],"focus":null,"hover":[]}""" }}],"planAssignments":[${(0 until statesEach).joinToString(",") { s -> "${assignmentCount + s % shared}" }}]}"""
	}
	val sharedEntries = assignmentCount + shared
	val sharedPlan = (0 until sharedEntries).joinToString(",") { k -> """{"variant":0,"entry":$k,"dashed":"${"x".repeat(2400)}"}""" }
	val sharedStyle = StyleExport.decode(export.replace("\"levels\":[$levels]", "\"levels\":[$sharedLevels]").replace("\"assignments\":[$planAssignments]", "\"assignments\":[$sharedPlan]").toByteArray())
	val sharedWhole = Json.parse(sharedStyle.plan!!.whole).obj("plan").field("assignments", "plan").arr("assignments")
	check("the plan sent once holds each shared entry once", sharedWhole.size == sharedEntries) { "${sharedWhole.size} entries for $sharedEntries" }
	for (s in listOf(0, 1, 41)) {
		val entry = sharedStyle.interaction[3].entries[s]
		var sharedLine: String? = null
		sharedStyle.laidOut(100.0, 100.0, 2.0, { _, l -> sharedLine = l; """["ok",[$zero,$zero,$zero,$zero],[]]""" }, entries = setOf(entry))
		val named = (Json.parse(sharedLine!!) as Json.Obj).fields
		val expected = assignmentCount + s % shared
		check("state $s names the plan entry it shares", named["entries"] == Json.Arr(listOf(Json.Num(expected.toDouble())))) { "${named["entries"]}" }
		check("state $s reads the plan its own line used to carry", laidPlan(sharedStyle.plan!!, named) == Json.parse(sharedStyle.plan!!.of(listOf(entry)))) { "" }
	}

	// Read plans are kept up to LayoutPlan.KEPT_CHARS characters, the least recently laid out let go first, the one asked for always.
	val big = (0 until 3).map { LayoutPlan(PlanText.json("{\"version\":\"dragon.markless-plan/1\",\"pad\":\"${"x".repeat((LayoutPlan.KEPT_CHARS / 2.5).toInt())}\"}", null)) }
	val reads = IntArray(3)
	fun keep(i: Int) = big[i].kept { reads[i]++; Any() }
	keep(0)
	keep(1)
	keep(0)
	keep(2)
	check("a plan laid out again stays read", reads[0] == 1) { reads.toList().toString() }
	keep(0)
	keep(1)
	check("the plan laid out least recently is let go past the budget, and read again when its page comes back", reads.toList() == listOf(1, 2, 1)) { reads.toList().toString() }
	val alone = LayoutPlan(PlanText.json("{\"pad\":\"${"x".repeat((LayoutPlan.KEPT_CHARS + 10).toInt())}\"}", null))
	var aloneReads = 0
	repeat(2) { alone.kept { aloneReads++; Any() } }
	check("a plan over the budget on its own is still kept while it is laid out", aloneReads == 1) { "$aloneReads reads" }
}

/** A style slot journals its new value; the plan's layout gets slot values and its moved write numbers patch the export. */
private fun styleSlots() {
	val payload = """{"version":"markless.native-view/0","component":"C","cells":[{"id":"c","name":"c","initial":1}],"slots":[{"id":"slot:x","value":{"binary":"*","left":{"cell":"c"},"right":{"literal":10}},"integer":true}],"nodes":[{"kind":"element","id":"h0","element":"div","parent":null,"style":["--x: ",{"slot":"slot:x"},"%"]},{"kind":"element","id":"h1","element":"button","parent":"h0"},{"kind":"element","id":"h2","element":"button","parent":"h0"},{"kind":"element","id":"h3","element":"button","parent":"h0"}],"events":[{"host":"h1","event":"activate","handler":"up"},{"host":"h2","event":"activate","handler":"same"},{"host":"h3","event":"activate","handler":"half"}],"handlers":[{"id":"up","ops":[{"op":"assign","cell":"c","value":{"binary":"+","left":{"cell":"c"},"right":{"literal":1}}}]},{"id":"same","ops":[{"op":"assign","cell":"c","value":{"cell":"c"}}]},{"id":"half","ops":[{"op":"assign","cell":"c","value":{"literal":0.25}}]}]}"""
	val r = Runtime(Payload.decode(payload.toByteArray()), MemoryStore())
	check("slots start at their values", r.slots() == listOf("slot:x" to 10.0)) { "${r.slots()}" }
	val up = r.dispatch("h1", EventName.Activate).joinToString(",") { it.toJson() }
	check("a slot whose value changed is journalled", up == """{"op":"slot","slot":"slot:x","value":20}""") { up }
	val same = r.dispatch("h2", EventName.Activate).joinToString(",") { it.toJson() }
	check("a slot whose value is the same is not", same == "") { same }
	val half = runCatching { r.dispatch("h3", EventName.Activate) }.exceptionOrNull()?.message
	check("an integer slot refuses a fraction", half == "style slot slot:x is 2.5, not a whole number") { "$half" }
	refuses("a style hole naming no slot", payload.replace("{\"slot\":\"slot:x\"}", "{\"slot\":\"slot:y\"}"), "unknown slot \"slot:y\"")
	refuses("a slot reading an unknown cell", payload.replace("\"left\":{\"cell\":\"c\"},\"right\":{\"literal\":10}", "\"left\":{\"cell\":\"d\"},\"right\":{\"literal\":10}"), "slot \"slot:x\" reads unknown cell \"d\"")

	fun hex(v: Double) = "\"${java.lang.Long.toHexString(v.toRawBits()).padStart(16, '0')}\""
	val export = """{"schema":"dragon.native-style-export/1","slots":[{"id":"slot:x","initial":10,"integer":true}],"targets":{"android":{"backend":"android-views","viewport":{"width":100,"height":100},"dpr":2,"states":[],"initial":0,"next":[[]],"assignments":[{"values":{},"nodes":[{"id":"h0","parent":null,"kind":"element","frame":{"x":0,"y":0,"width":10,"height":10},"writes":[{"kind":"background-color","color":{"r":1,"g":2,"b":3,"alpha":255}}]}]}],"plan":{"version":"dragon.markless-plan/1"}}}}"""
	val style = StyleExport.decode(export.toByteArray())
	check("export slots decode", style.slots.map { it.id to it.initial } == listOf("slot:x" to 10.0) && style.slots[0].integer) { "${style.slots}" }
	var given: Json? = null
	fun layout(path: String) = { _: LayoutPlan, line: String ->
		given = Json.parse(line).obj("line")["slots"]
		val zero = hex(0.0)
		"""["ok",[$zero,$zero,$zero,$zero],[["h0",[$zero,$zero,${hex(10.0)},${hex(10.0)}],null,null,null,null]],[["h0","background-color",$path,${hex(200.0)}]]]"""
	}
	val laid = style.laidOut(100.0, 100.0, 2.0, layout("[\"color\",\"g\"]"), listOf(20.0))
	check("the layout line carries each slot's bit pattern", given == Json.Arr(listOf(Json.Str(hex(20.0).trim('"'))))) { "$given" }
	val writes = laid.assignments[0].byId.getValue("h0").writes
	check("a moved channel patches its write", writes == listOf(StyleWrite.BackgroundColor(Rgba(1, 200, 3, 255)))) { "$writes" }
	val undecided = style.laidOut(100.0, 100.0, 2.0, { _, _ ->
		val zero = hex(0.0)
		"""["ok",["undecided","m3","an overflow clip on a box the page scrolls"],[["h0",[$zero,$zero,${hex(10.0)},${hex(10.0)}],null,null,null,null]],[]]"""
	}, listOf(20.0))
	check("a layout that leaves the page range undecided keeps Dragon's reason", undecided.assignments[0].pageScroll == null && undecided.pageScrollUndecided == "m3: an overflow clip on a box the page scrolls") { "${undecided.pageScrollUndecided}" }
	val bad = runCatching { style.laidOut(100.0, 100.0, 2.0, layout("[\"colour\",\"g\"]"), listOf(20.0)) }.exceptionOrNull()?.message
	check("a write path the host cannot write is refused by name", bad != null && "h0" in bad && "background-color" in bad && "[\"colour\",\"g\"]" in bad) { "$bad" }
	val count = runCatching { style.laidOut(100.0, 100.0, 2.0, layout("[\"color\",\"g\"]")) }.exceptionOrNull()?.message
	check("a layout without the slot values is refused", count != null && "1 slots" in count) { "$count" }
	val plain = StyleExport.decode(export.replace(",\"plan\":{\"version\":\"dragon.markless-plan/1\"}", "").replace("\"slots\":[{\"id\":\"slot:x\",\"initial\":10,\"integer\":true}],", "").toByteArray())
	check("an export without slots has none", plain.slots.isEmpty()) { "${plain.slots}" }
	val unplanned = runCatching { StyleExport.decode(export.replace(",\"plan\":{\"version\":\"dragon.markless-plan/1\"}", "").toByteArray()) }.exceptionOrNull()?.message
	check("an export with slots needs a plan", unplanned != null && "no layout plan" in unplanned) { "$unplanned" }
}

/** Dragon's radius components (horizontal then vertical, top-left first) as Android's corners: (x, y) per corner, in device px. */
private fun cornerRadii() {
	val circle = StyleWrite.BorderRadius(List(8) { true to 50.0 }).cornerRadii(120.0, 120.0, 3.0)
	check("border-radius: 50% on a square is a circle", circle == List(8) { 60.0 }) { "$circle" }
	val ellipse = StyleWrite.BorderRadius(List(8) { true to 50.0 }).cornerRadii(120.0, 60.0, 3.0)
	check("a percentage takes its corner's axis of the box", ellipse == List(4) { listOf(60.0, 30.0) }.flatten()) { "$ellipse" }
	val pairs = StyleWrite.BorderRadius(listOf(1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0).map { false to it }).cornerRadii(400.0, 400.0, 2.0)
	check("each corner pairs its horizontal and vertical radius", pairs == listOf(2.0, 10.0, 4.0, 12.0, 6.0, 14.0, 8.0, 16.0)) { "$pairs" }
	val shrunk = StyleWrite.BorderRadius(List(8) { true to 100.0 }).cornerRadii(120.0, 120.0, 3.0)
	check("radii that would overlap shrink until they fit", shrunk == List(8) { 60.0 }) { "$shrunk" }
	val decoded = StyleExport.decode("""{"schema":"dragon.native-style-export/1","targets":{"android":{"backend":"android-views","viewport":{"width":100,"height":100},"dpr":1,"states":[],"initial":0,"next":[[]],"assignments":[{"values":{},"nodes":[{"id":"h0","parent":null,"kind":"element","frame":{"x":0,"y":0,"width":40,"height":40},"borderWidths":{"top":0,"right":0,"bottom":0,"left":0},"writes":[{"kind":"border-radius","key":"dragonRadius.radiiPx","lengths":${List(8) { """{"percent":true,"value":50}""" }}}]}]}]}}}""".toByteArray())
	val write = decoded.assignments[0].nodes[0].writes.single() as StyleWrite.BorderRadius
	check("a percentage radius is read, not refused", write.radii == List(8) { true to 50.0 }) { "${write.radii}" }
}

/** The S55 rung's app style, built at a Dragon whose ungrouped export shares the plan entry of interaction states that lay out alike. */
private fun sharedPlanEntries(fixtures: File) {
	val bytes = File(fixtures, "s55-shared-plan-entries.native-app-style.json").readBytes()
	val file = Json.parse(bytes).obj("fixture").getValue("targets").obj("targets").getValue("android").obj("android").getValue("routes").arr("routes")[0].obj("route")
	val entries = file.getValue("plan").obj("plan").getValue("assignments").arr("assignments").map { it.text() }
	val planned = file.getValue("interaction").obj("interaction").getValue("levels").arr("levels").flatMap { l -> l.obj("level").getValue("planAssignments").arr("planAssignments").map { it.num("entry").toInt() } }
	check("the fixture's interaction states share a plan entry", planned.toSet().size < planned.size) { "$planned" }
	val style = StyleExport.decodeApp(bytes).getValue("/")
	val states = style.interaction.flatMap { it.entries }
	check("each state's names are its plan entry's", style.planNames.size == style.assignments.size) { "${style.planNames.size} of ${style.assignments.size}" }
	for ((s, k) in states.withIndex())
		check("state $k is laid out as the plan entry its level names", style.plan!!.of(listOf(k)).contains("\"assignments\":[${entries[planned[s]]}]")) { style.plan!!.of(listOf(k)).takeLast(200) }
	val own = String(bytes).replaceFirst("\"planAssignments\":[${planned[0]}", "\"planAssignments\":[0")
	val refused = runCatching { StyleExport.decodeApp(own.toByteArray()) }.exceptionOrNull()?.message
	check("a state naming an assignment's own plan entry is refused", refused != null && "plan entry after the assignments'" in refused) { "$refused" }
}

/** The same app style shipped as an index and one file per route: a route's file is read when its screen asks, once. */
private fun routeFiles(fixtures: File) {
	val bytes = File(fixtures, "s55-shared-plan-entries.native-app-style.json").readBytes()
	val root = Json.parse(bytes) as Json.Obj
	val android = root.fields.getValue("targets").obj("targets").getValue("android") as Json.Obj
	val routes = android.fields.getValue("routes").arr("routes")
	val files = routes.withIndex().associate { (k, r) -> "markless/styles/$k.json" to r.text().toByteArray() }
	val index = Json.Obj(LinkedHashMap(root.fields).apply {
		put("targets", Json.Obj(linkedMapOf("android" to Json.Obj(LinkedHashMap(android.fields).apply {
			put("routes", Json.Arr(routes.withIndex().map { (k, r) -> Json.Obj(linkedMapOf("pattern" to r.obj("route").getValue("pattern"), "file" to Json.Str("markless/styles/$k.json"))) }))
		}))))
	}).text().toByteArray()
	val read = ArrayList<String>()
	val app = StyleExport.openApp(index) { read.add(it); files.getValue(it) }
	check("the index lists every route", app.patterns == setOf("/", "/notes/[id]")) { "${app.patterns}" }
	check("no route file is read at launch", read.isEmpty()) { "$read" }
	val opened = app.route("/notes/[id]")
	app.route("/notes/[id]")
	check("a route's file is read once, when its screen asks", read == listOf("markless/styles/1.json")) { "$read" }
	val whole = StyleExport.decodeApp(bytes).getValue("/notes/[id]")
	check("a route read from its file is the route the whole file gives", opened?.assignments?.map { a -> a.nodes.map { it.id } } == whole.assignments.map { a -> a.nodes.map { it.id } } && opened?.planNames == whole.planNames) { "differs" }
	check("a route the index lacks has no styles", app.route("/missing") == null) { "styled" }
}

/** The S21 rung's app style and payload as the harness builds them (proofs/s21-styled-rows, Dragon branch cw/markless-rows). */
private fun rowStyles(fixtures: File) {
	val style = StyleExport.decodeApp(File(fixtures, "s21-styled-rows.native-app-style.json").readBytes()).getValue("/")
	val page = AppPayload.decodeOrNull(Json.parse(File(fixtures, "s21-styled-rows.payload.json").readBytes()))!!.routes.single { it.route.pattern == "/" }.page
	val runtime = Runtime(page)
	val cells = page.cells.filter { it.styled }.map { it.id }
	val branches = page.nodes.filter { it is Node.Branch && it.row == null }.map { it.id }
	val rowStates = style.rowStates(page)
	check("the export's row state is the row class", rowStates == setOf("h5#class")) { "$rowStates" }
	val start = runCatching { style.start(cells, runtime::value, false, true, branches, runtime::styleArm, rowStates) }
	check("a page with styled rows starts at the template's own row state", start.isSuccess) { start.exceptionOrNull().toString() }
	val k = start.getOrNull() ?: return
	val rows = style.shownRows(page, runtime)(k).getValue("repeat:0")
	check("each row is listed by its key", rows.map { it.key } == listOf("a", "b")) { "${rows.map { it.key }}" }
	// The template is laid out at the first value the class lists, `note pinned`: row b's.
	check("each row takes the assignment its own class reaches", rows[1].assignment == k && rows[0].assignment != k) { "${rows.map { it.assignment }} from $k" }
	check("a row's text is its own", rows[1].texts["h6:text0"] == "Call the plumber about the kitchen tap before Friday") { "${rows[1].texts}" }
	// The page is laid out again for its rows only when their inputs moved: read twice with no journal between they are equal and
	// give the same rows; adding a note moves them.
	val before = RowInputs(runtime)
	check("the rows' inputs read twice with no journal between are equal", RowInputs(runtime) == before) { "" }
	check("equal inputs give the same rows", style.shownRows(page, before)(k) == style.shownRows(page, runtime)(k)) { "" }
	runtime.dispatch("h7", EventName.Activate)
	val after = RowInputs(runtime)
	check("adding a row moves the rows' inputs", after != before) { "" }
	check("the moved inputs give the new row", style.shownRows(page, after)(k).getValue("repeat:0").size == 3) { "${style.shownRows(page, after)(k)}" }
}

/** The S23 rung's: each size's aria-pressed is a comparison with the picked size, so its row state lists "true" and "false". */
private fun rowPressedStyles(fixtures: File) {
	val style = StyleExport.decodeApp(File(fixtures, "s23-styled-row-pressed.native-app-style.json").readBytes()).getValue("/")
	val page = AppPayload.decodeOrNull(Json.parse(File(fixtures, "s23-styled-row-pressed.payload.json").readBytes()))!!.routes.single { it.route.pattern == "/" }.page
	val runtime = Runtime(page)
	val branches = page.nodes.filter { it is Node.Branch && it.row == null }.map { it.id }
	val start = runCatching { style.start(page.cells.filter { it.styled }.map { it.id }, runtime::value, false, true, branches, runtime::styleArm, style.rowStates(page)) }
	check("a page whose rows' aria-pressed follows a comparison starts", start.isSuccess) { start.exceptionOrNull().toString() }
	val k = start.getOrNull() ?: return
	val rows = runCatching { style.shownRows(page, runtime)(k).getValue("repeat:0") }
	check("each row's aria-pressed is a value its row state lists", rows.isSuccess) { rows.exceptionOrNull().toString() }
	// The template is laid out pressed, the first value the comparison gives: the picked Medium's row.
	check("only the picked row takes the pressed assignment", rows.getOrNull()?.map { it.assignment == k } == listOf(false, true, false)) { "${rows.getOrNull()?.map { it.key to it.assignment }} from $k" }
}

/** The S30 rung's app style (proofs/s30-runtime-image): a card template whose img src follows its row, and a thumbnail whose src can be absent. */
private fun runtimeImages(fixtures: File) {
	val bytes = File(fixtures, "s30-runtime-image.native-app-style.json").readBytes()
	val style = StyleExport.decodeApp(bytes).getValue("/")
	val nodes = style.assignments[style.initial].nodes
	val card = nodes.single { it.id == "h5" }.runtimeImage
	val thumb = nodes.single { it.id == "h8" }.runtimeImage
	check("a runtime-image write keeps its fit and position", card?.fit == "cover" && card.position == listOf(true to 50.0, true to 50.0) && thumb?.fit == "contain" && thumb.position == listOf(true to 0.0, true to 100.0)) { "$card $thumb" }
	check("only an img whose src can be absent has a no-image outline", card?.outline == null && thumb?.outline == Rgba(192, 192, 192, 255)) { "${card?.outline} ${thumb?.outline}" }
	check("each img whose src the app sets has a write", nodes.filter { it.runtimeImage != null }.map { it.id } == listOf("h5", "h8")) { "${nodes.filter { it.runtimeImage != null }.map { it.id }}" }
	val place = nodes.single { it.id == "h8" }.runtimeImagePlace
	check("a runtime image is placed at its write's content box", place?.content == Frame(47.0, 34111.0 / 64, 189.0, 189.0) && place.originX == 42.0) { "$place" }
	// Every box 30 device px further right, its frame as the export's, at a phone 2 dp narrower.
	val k = style.initial
	val dragonId = style.planNames[k].entries.associate { (d, m) -> m to d }
	val framed = HashSet<String>()
	fun bits(v: Double) = "\"${java.lang.Long.toHexString(v.toRawBits()).padStart(16, '0')}\""
	val rows = nodes.mapNotNull { n ->
		val f = n.frame ?: return@mapNotNull null
		val top = n.parent == null || n.parent !in framed
		framed.add(n.id)
		val w = n.borderWidths?.let { listOf(it.top, it.right, it.bottom, it.left).joinToString(",", "[", "]") { x -> bits(x) } } ?: "null"
		"[\"${dragonId[n.id] ?: n.id}\",[${listOf(if (top) f.x + 30 else f.x, f.y, f.width, f.height).joinToString(",") { bits(it) }}],$w,null,null,null]"
	}
	val answer = "[\"ok\",[${List(4) { bits(0.0) }.joinToString(",")}],[${rows.joinToString(",")}]]"
	val laid = style.laidOut(409.0, 818.0, 2.625, { _, _ -> answer })
	val moved = laid.assignments[k].byId["h8"]?.runtimeImagePlace
	check("a phone layout places the content box from its own frame and the export's padding", moved != null && Math.abs(moved.content.x - 77.0) < 1e-9 && moved.content.width == 189.0 && moved.originX == 72.0) { "$moved" }
	val wide = String(bytes).replace("\"alpha\":255},\"width\":1}", "\"alpha\":255},\"width\":2}")
	check("a runtime-image write with another outline width is refused", runCatching { StyleExport.decodeApp(wide.toByteArray()) }.isFailure) { "decoded" }
}

/**
 * The S49 rung's page (proofs/s49-pressed-focused): pressing the card or focusing the checkbox changes only colours, so Dragon's
 * planSameLayout pairs each interaction state with its assignment, and the state is made from the assignment's answer.
 */
private fun sameLayout(fixtures: File) {
	val text = File(fixtures, "s49-pressed-focused.native-app-style.json").readText()
	fun page(same: String? = null) = StyleExport.decodeApp((if (same == null) text else text.replace("\"planSameLayout\":[0,1,0,1]", "\"planSameLayout\":$same")).toByteArray()).getValue("/")
	val style = page()
	fun bits(v: Double) = "\"${java.lang.Long.toHexString(v.toRawBits()).padStart(16, '0')}\""
	// Entry 0's boxes, each 6 device px further right.
	val framed = style.assignments[0].nodes.filter { it.frame != null }
	val boxes = framed.map { n ->
		val f = n.frame!!
		val w = n.borderWidths?.let { listOf(it.top, it.right, it.bottom, it.left).joinToString(",", "[", "]") { x -> bits(x) } } ?: "null"
		"[\"${n.id}\",[${listOf(f.x + 6, f.y, f.width, f.height).joinToString(",") { bits(it) }}],$w,null,null,null]"
	}
	val marks = framed.filter { it.drawsCheckbox }.map { n -> "[\"${n.id}\",${bits(0.0)},${bits(0.0)},${bits(39.0)},false,${bits(4.0)},${bits(0.0)},${bits(0.0)},${bits(3.0)},[${List(6) { bits(1.0) }.joinToString(",")}],${bits(3.0)}]" }
	val answer = "[\"ok\",[${List(4) { bits(0.0) }.joinToString(",")}],[${boxes.joinToString(",")}]${if (marks.isEmpty()) "" else ",[\"checkbox-marks\",[${marks.joinToString(",")}]]"}]"
	var calls = 0
	val layout = { _: LayoutPlan, _: String -> calls++; answer }
	val relaid = style.laidOut(402.0, 778.0, 3.0, layout, entries = setOf(0))
	val pressed = style.interaction[0].entries
	check("each state of a page lays out as its assignment, by planSameLayout", pressed.all { style.plan!!.classes(listOf(it)) == style.plan.classes(listOf(0)) } && style.plan!!.classes(listOf(0)) != style.plan.classes(listOf(1))) { "${style.interaction}" }
	check("a state that lays out as a laid entry is laid alike", relaid.laidAlike == pressed.toSet()) { "${relaid.laidAlike} for $pressed" }
	for (e in pressed) {
		val made = relaid.assignments[e]
		check("state $e takes the laid entry's boxes and keeps its own look", made.nodes.map { it.frame } == relaid.assignments[0].nodes.map { it.frame } && made.nodes.map { it.writes } == style.assignments[e].nodes.map { it.writes }) { "$e" }
	}
	check("a state made from an answer calls Dragon once in all", calls == 1) { "$calls calls" }
	style.laidOut(402.0, 778.0, 3.0, layout, entries = setOf(pressed[1]), previous = relaid)
	check("a state shown later at the same inputs takes the answer it shares", calls == 1) { "$calls calls" }
	val apart = page("[0,1,2,3]")
	calls = 0
	val alone = apart.laidOut(402.0, 778.0, 3.0, layout, entries = setOf(0))
	apart.laidOut(402.0, 778.0, 3.0, layout, entries = setOf(pressed[0]), previous = alone)
	check("an entry whose layout input differs is laid out by Dragon", alone.laidAlike.isEmpty() && calls == 2) { "${alone.laidAlike}, $calls calls" }
	apart.laidOut(390.0, 778.0, 3.0, layout, entries = setOf(0), previous = alone)
	check("an answer at another size is not reused", calls == 3) { "$calls calls" }
	for (bad in listOf("[0,1,0]", "[0,1,0,2]", "[0,2,0,1]", "[0,1,0,1.5]"))
		check("planSameLayout $bad is refused", runCatching { page(bad) }.isFailure) { "decoded" }
}

/** The S28 rung's: a z-index box in .actions in .card, both with later siblings, which Dragon paints in html's stacking order. */
private fun rehostedStacking(fixtures: File) {
	val text = File(fixtures, "s28-rehosted-stacking.native-app-style.json").readText()
	val page = StyleExport.decodeApp(text.toByteArray()).getValue("/")
	val styled = page.assignments[page.initial]
	val views = setOf("h0", "h2", "h2:text0", "h3", "h4", "h5", "h5:text0", "h6", "h6:text0", "h7", "h7:text0")
	fun place(id: String, parent: String?) = styled.byId.getValue(id).let { s -> s.writes.filterIsInstance<StyleWrite.PaintOrder>().firstOrNull()?.let { stackingParent(s, it, styled, views::contains, parent) } }
	check("a box html orders past .actions and .card, which have later siblings, is placed in the page's top box", place("h5", "h4") == "h0") { "${place("h5", "h4")}" }
	check("a box without an order stays where it is", place("h7", "h0") == null) { "" }
	val writesIndex = Json.parse(text).obj("app").field("targets", "app").obj("targets").field("android", "targets").obj("android")
	val h4 = (writesIndex.field("routes", "android").arr("routes")[0].obj("route").field("assignments", "route").arr("assignments")[0].obj("a").field("nodes", "a").arr("nodes").first { it.obj("n")["id"] == Json.Str("h4") }).obj("n").field("writes", "n").num("writes").toInt()
	val lists = writesIndex.field("writes", "android").arr("writes")
	val clipped = Json.Obj(LinkedHashMap(Json.parse(text).obj("app")).also { app ->
		val targets = LinkedHashMap(app.getValue("targets").obj("targets"))
		val android = LinkedHashMap(targets.getValue("android").obj("android"))
		android["writes"] = Json.Arr(lists.mapIndexed { i, l -> if (i == h4) Json.Arr(l.arr("w") + Json.parse("""{"kind":"padding-box-clip","key":"dragonClip.frame"}""")) else l })
		targets["android"] = Json.Obj(android)
		app["targets"] = Json.Obj(targets)
	}).text()
	val clippedPage = StyleExport.decodeApp(clipped.toByteArray()).getValue("/")
	val c = clippedPage.assignments[clippedPage.initial]
	val err = runCatching { c.byId.getValue("h5").let { s -> stackingParent(s, s.writes.filterIsInstance<StyleWrite.PaintOrder>().first(), c, views::contains, "h4") } }.exceptionOrNull()?.message
	check("a box painted past an ancestor that clips is refused by name", err == "\"h5\" paints in html's stacking order past h4, which clips or scrolls; not implemented on Android") { "$err" }
	// check-in /settings: the open site list (z-index 5) sits in .picker (position: relative, z-index auto), which Dragon also
	// paints in html's order; the list is placed in the page's top box, past the ordered ancestor.
	val ordered = Json.Obj(LinkedHashMap(Json.parse(text).obj("app")).also { app ->
		val targets = LinkedHashMap(app.getValue("targets").obj("targets"))
		val android = LinkedHashMap(targets.getValue("android").obj("android"))
		android["writes"] = Json.Arr(lists.mapIndexed { i, l -> if (i == h4) Json.Arr(l.arr("w") + Json.parse("""{"kind":"paint-order","host":"html","bucket":1,"rank":0,"index":0,"key":"dragonStacking.order"}""")) else l })
		targets["android"] = Json.Obj(android)
		app["targets"] = Json.Obj(targets)
	}).text()
	val orderedPage = StyleExport.decodeApp(ordered.toByteArray()).getValue("/")
	val o = orderedPage.assignments[orderedPage.initial]
	val past = o.byId.getValue("h5").let { s -> stackingParent(s, s.writes.filterIsInstance<StyleWrite.PaintOrder>().first(), o, views::contains, "h4") }
	check("a box painted past an ancestor that is also paint-ordered is placed in the page's top box", past == "h0") { "$past" }
}

/** The S45 rung's: texts in inline spans, which Dragon parents to the span's block container, a <p>. */
private fun flattenedInline(fixtures: File) {
	val text = File(fixtures, "s45-text-interpolations.native-app-style.json").readText()
	val page = StyleExport.decodeApp(text.toByteArray()).getValue("/")
	val styled = page.assignments[page.initial]
	val inline = page.inlineBoxes[page.initial]
	check("the plan names the spans as inline boxes and the <p>s as none", inline == setOf("h3", "h5", "h7", "h9")) { "$inline" }
	check("a span's text is a child of the span's block in the export", styled.byId.getValue("h3:text0").parent == "h2") { "${styled.byId.getValue("h3:text0").parent}" }
	val parents = mapOf("h3" to "h2", "h2" to "h0")
	val placed = runCatching { checkFlattenedInline("h3:text0", "h3", "h2", styled, inline) { parents[it] } }
	check("a text in a transparent span Dragon lays out flat is placed", placed.isSuccess) { "${placed.exceptionOrNull()}" }
	val app = Json.parse(text).obj("app")
	val android = app.getValue("targets").obj("targets").getValue("android").obj("android")
	val h3 = android.getValue("routes").arr("routes")[0].obj("route").getValue("assignments").arr("assignments")[0].obj("a").getValue("nodes").arr("nodes").first { it.obj("n")["id"] == Json.Str("h3") }.obj("n").getValue("writes").num("writes").toInt()
	val painted = Json.Obj(LinkedHashMap(app).also { a ->
		val targets = LinkedHashMap(a.getValue("targets").obj("targets"))
		val target = LinkedHashMap(android)
		target["writes"] = Json.Arr(android.getValue("writes").arr("writes").mapIndexed { i, l -> if (i == h3) Json.Arr(l.arr("w") + Json.parse("""{"kind":"background-color","color":{"r":255,"g":0,"b":0,"alpha":255},"key":"backgroundColor"}""")) else l })
		targets["android"] = Json.Obj(target)
		a["targets"] = Json.Obj(targets)
	}).text()
	val paintedPage = StyleExport.decodeApp(painted.toByteArray()).getValue("/")
	val err = runCatching { checkFlattenedInline("h3:text0", "h3", "h2", paintedPage.assignments[paintedPage.initial], inline) { parents[it] } }.exceptionOrNull()?.message
	check("a text in a span that paints a background is refused by name", err == "\"h3:text0\": its inline box h3 paints a background, which Android does not draw on a box Dragon lays out flat in h2") { "$err" }
	// A <br> in the plan, as shop's account page has: no border box either, so its border-widths write is not a missing box.
	val withBreak = StyleExport.decodeApp(text.replace("\"kind\":\"inline\",\"id\":\"h9\"", "\"kind\":\"br\",\"id\":\"h9\"").toByteArray()).getValue("/")
	check("the plan's <br> boxes are borderless as its inline boxes are", withBreak.inlineBoxes[withBreak.initial] == setOf("h3", "h5", "h7", "h9")) { "${withBreak.inlineBoxes[withBreak.initial]}" }
}

/** The S47 rung's: a keyed @for row <li><p>text <span>text</span> text</p></li>, with one row's copy ("<id>@a") as the live rows layout adds it. */
private fun rowFlattenedInline(fixtures: File) {
	val page = StyleExport.decodeApp(File(fixtures, "s47-row-inline-text.native-app-style.json").readBytes()).getValue("/")
	val template = page.assignments[page.initial]
	val inline = page.inlineBoxes[page.initial]
	check("the plan names the row's span as an inline box", inline == setOf("h5")) { "$inline" }
	val row = listOf("h3", "h4", "h4:text0", "h5", "h5:text0", "h4:text1")
	fun withRow(span: (StyledNode) -> StyledNode = { it }) = template.copy(nodes = template.nodes + row.map { id ->
		val n = template.byId.getValue(id)
		val copy = n.copy(id = "$id@a", parent = n.parent?.let { if (it in row) "$it@a" else it })
		if (id == "h5") span(copy) else copy
	})
	val styled = withRow()
	val payloadParents = mapOf("h5:text0" to "h5", "h5" to "h4", "h4" to "h3", "h3" to "h2")
	val parent = { id: String -> payloadParents[id.substringBefore('@')]?.let { rowCopyOf(id, it, styled) } }
	check("a row copy's payload parent is its parent's copy in the row", parent("h5:text0@a") == "h5@a" && parent("h5@a") == "h4@a") { "${parent("h5:text0@a")} ${parent("h5@a")}" }
	check("a row's top box keeps the list's parent, which no row copies", parent("h3@a") == "h2") { "${parent("h3@a")}" }
	check("an inner row's copy finds its parent's copy in the outer row", rowCopyOf("x@a@k", "h4", styled) == "h4@a") { rowCopyOf("x@a@k", "h4", styled) }
	val placed = runCatching { checkFlattenedInline("h5:text0@a", "h5@a", "h4@a", styled, inline, parent) }
	check("a row's text in a transparent span Dragon lays out flat is placed", placed.isSuccess) { "${placed.exceptionOrNull()}" }
	val painted = withRow { it.copy(writes = it.writes + StyleWrite.BackgroundColor(Rgba(255, 0, 0, 255))) }
	val err = runCatching { checkFlattenedInline("h5:text0@a", "h5@a", "h4@a", painted, inline) { id -> payloadParents[id.substringBefore('@')]?.let { rowCopyOf(id, it, painted) } } }.exceptionOrNull()?.message
	check("a row's text in a span copy that paints a background is refused by name", err == "\"h5:text0@a\": its inline box h5@a paints a background, which Android does not draw on a box Dragon lays out flat in h4@a") { "$err" }
}

/** The S24 rung's: a styled select's arrow write, and the arrow geometry Dragon's plan layout gives as a 4th element. */
private fun selectArrows(fixtures: File) {
	val bytes = File(fixtures, "s24-styled-select.native-app-style.json").readBytes()
	val style = StyleExport.decodeApp(bytes).getValue("/")
	val laid = File(fixtures, "s24-styled-select.layout.json").readText()
	val select = style.assignments[0].byId.getValue("h3")
	check("decodes a select's arrow write", select.writes.filterIsInstance<StyleWrite.SelectArrow>().map { it.color } == listOf(Rgba(29, 42, 36, 255))) { "${select.writes}" }
	check("a select with appearance: none draws no arrow", !style.assignments[0].byId.getValue("h5").drawsSelectArrow) { "" }
	check("the export plans no rows for a select's options", style.planRepeats.isEmpty()) { "${style.planRepeats}" }
	val out = runCatching { style.laidOut(412.0, 870.0, 2.625, { _, _ -> laid }) }
	check("reads the plan layout's menulist arrows", out.isSuccess) { out.exceptionOrNull().toString() }
	out.getOrNull()?.let { e ->
		check("the select takes Dragon's arrow", e.assignments[0].byId.getValue("h3").selectArrow == SelectArrow(2.0, listOf(923.0, 55.0, 933.0, 65.0, 944.0, 55.0))) { "${e.assignments[0].byId.getValue("h3").selectArrow}" }
		check("only the select that draws one has an arrow", e.assignments[0].nodes.count { it.selectArrow != null } == 1) { "" }
	}
	val parts = (Json.parse(laid) as Json.Arr).items
	fun layoutFails(name: String, result: String, fragment: String) {
		val err = runCatching { style.laidOut(412.0, 870.0, 2.625, { _, _ -> result }) }.exceptionOrNull()?.message
		check(name, err != null && err.contains(fragment)) { "error was: $err" }
	}
	layoutFails("a select-arrow write with no arrow geometry names the node", Json.Arr(parts.take(3)).text(), "\"h3\" draws a drop-down arrow, but Dragon's layout gives it no arrow geometry")
	layoutFails("a 4th element other than menulist-arrows is refused", Json.Arr(parts.take(3) + Json.Arr(listOf(Json.Str("other"), Json.Arr(emptyList())))).text(), "unknown tag other")
	val root = Json.parse(bytes) as Json.Obj
	val target = (root.fields.getValue("targets") as Json.Obj).fields.getValue("android") as Json.Obj
	val route = ((target.fields.getValue("routes") as Json.Arr).items[0] as Json.Obj).fields
	route.remove("plan")
	route.remove("planNames")
	route.remove("planRepeats")
	val err = runCatching { StyleExport.decodeApp(root.text().toByteArray()) }.exceptionOrNull()?.message
	check("a select-arrow write in an export with no plan names the node", err?.contains("\"h3\" draws a drop-down arrow, whose geometry only Dragon's plan layout gives, and the export has no plan") == true) { "error was: $err" }
}

/** The S27 rung's: a themed checkbox's colours, and the marks Dragon's plan layout gives in its tagged checkbox-marks suffix. */
private fun checkboxMarks(fixtures: File) {
	val bytes = File(fixtures, "s27-styled-checkbox.native-app-style.json").readBytes()
	val style = StyleExport.decodeApp(bytes).getValue("/")
	val laid = File(fixtures, "s27-styled-checkbox.layout.json").readText()
	val box = style.assignments[0].byId.getValue("h3")
	val white = Rgba(255, 255, 255, 255)
	check("decodes a themed checkbox's colours", box.writes.filterIsInstance<StyleWrite.Checkbox>().map { it.colors } == listOf(CheckboxColors(white, Rgba(118, 118, 118, 255), white, Rgba(194, 65, 12, 255), white))) { "${box.writes}" }
	val out = runCatching { style.laidOut(412.0, 870.0, 2.625, { _, _ -> laid }) }
	check("reads the plan layout's checkbox marks", out.isSuccess) { out.exceptionOrNull().toString() }
	fun bits(hex: String) = java.lang.Double.longBitsToDouble(java.lang.Long.parseUnsignedLong(hex, 16))
	val expected = CheckboxMarks(0.0, bits("3ff5000000000000"), bits("404b900000000000"), false, bits("4015000000000000"), bits("3fe0cccccccccccd"), bits("3ff5000000000000"), bits("4005000000000000"),
		listOf("40260ccccccccccd", "403ce00000000000", "40360ccccccccccd", "4043f33333333333", "40460ccccccccccd", "4028accccccccccd").map(::bits), bits("4021a3d70a3d70a4"))
	out.getOrNull()?.let { e ->
		for ((k, a) in e.assignments.withIndex()) {
			check("assignment $k's checkbox takes Dragon's marks", a.byId.getValue("h3").checkboxMarks == expected) { "${a.byId.getValue("h3").checkboxMarks}" }
			check("assignment $k: only the checkbox has marks", a.nodes.count { it.checkboxMarks != null } == 1) { "" }
		}
	}
	val parts = (Json.parse(laid) as Json.Arr).items
	fun layoutFails(name: String, result: String, fragment: String) {
		val err = runCatching { style.laidOut(412.0, 870.0, 2.625, { _, _ -> result }) }.exceptionOrNull()?.message
		check(name, err != null && err.contains(fragment)) { "error was: $err" }
	}
	layoutFails("a checkbox write with no marks names the node", Json.Arr(parts.take(3)).text(), "\"h3\" draws a themed checkbox, but Dragon's layout gives it no marks")
	layoutFails("a tag given twice is refused", Json.Arr(parts + parts[3]).text(), "checkbox-marks is given twice")
	val suffix = (parts[3] as Json.Arr).items
	val entry = ((suffix[1] as Json.Arr).items[0] as Json.Arr).items
	val stray = Json.Arr(listOf(Json.Str("h9")) + entry.drop(1))
	layoutFails("marks for a node with no box are refused", Json.Arr(parts.take(3) + Json.Arr(listOf(suffix[0], Json.Arr((suffix[1] as Json.Arr).items + stray)))).text(), "gives checkbox marks for h9")
	val arrows = Json.Arr(listOf(Json.Str("menulist-arrows"), Json.Arr(emptyList())))
	for ((name, order) in listOf("before" to parts.take(3) + arrows + parts[3], "after" to parts + arrows)) {
		val r = runCatching { style.laidOut(412.0, 870.0, 2.625, { _, _ -> Json.Arr(order).text() }) }
		check("the tagged suffixes are read by tag, the arrows $name the marks", r.getOrNull()?.assignments?.get(0)?.byId?.getValue("h3")?.checkboxMarks == expected) { r.exceptionOrNull().toString() }
	}
	val root = Json.parse(bytes) as Json.Obj
	val target = (root.fields.getValue("targets") as Json.Obj).fields.getValue("android") as Json.Obj
	val route = ((target.fields.getValue("routes") as Json.Arr).items[0] as Json.Obj).fields
	route.remove("plan")
	route.remove("planNames")
	route.remove("planRepeats")
	val err = runCatching { StyleExport.decodeApp(root.text().toByteArray()) }.exceptionOrNull()?.message
	check("a checkbox write in an export with no plan names the node", err?.contains("\"h3\" draws a themed checkbox, whose marks only Dragon's plan layout gives, and the export has no plan") == true) { "error was: $err" }
}

/** A slotted page with a menulist-button select (Dragon's slots example and a select): the plan layout gives the slot writes, then the arrows, tagged and last. */
private fun slottedSelectArrows(fixtures: File) {
	val style = StyleExport.decodeApp(File(fixtures, "slotted-select.native-app-style.json").readBytes()).getValue("/")
	val laid = File(fixtures, "slotted-select.android.layout.json").readText()
	val values = style.slots.map { it.initial }
	val out = runCatching { style.laidOut(411.0, 818.0, 2.625, { _, _ -> laid }, values) }
	check("a slotted layout with arrows decodes", out.isSuccess) { out.exceptionOrNull().toString() }
	out.getOrNull()?.let { e ->
		check("the slotted page's select takes its arrow", e.assignments[0].byId.getValue("h20").selectArrow == SelectArrow(2.0, listOf(1004.0, 34.0, 1014.0, 44.0, 1025.0, 34.0))) { "${e.assignments[0].byId.getValue("h20").selectArrow}" }
		check("the slot writes still patch their writes", e.assignments[0].byId.getValue("h8").writes.filterIsInstance<StyleWrite.BackgroundColor>().single().color.r == 200) { "${e.assignments[0].byId.getValue("h8").writes}" }
	}
	val parts = (Json.parse(laid) as Json.Arr).items
	fun fails(name: String, result: List<Json>, fragment: String) {
		val err = runCatching { style.laidOut(411.0, 818.0, 2.625, { _, _ -> Json.Arr(result).text() }, values) }.exceptionOrNull()?.message
		check(name, err != null && fragment in err) { "error was: $err" }
	}
	fails("a slotted layout's arrows must be tagged", parts.take(4) + Json.Arr(listOf(Json.Str("other"), Json.Arr(emptyList()))), "unknown tag other")
	fails("a slotted layout without its slot writes is refused", parts.take(3) + parts[4], "plan layout")
	fails("a slotted layout with no arrows leaves its select without one", parts.take(4), "\"h20\" draws a drop-down arrow, but Dragon's layout gives it no arrow geometry")
}

fun main(args: Array<String>) {
	routes()
	arrays()
	attributeRule()
	ops()
	overlays()
	jsOps()
	numberFormatting()
	styleExport(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	appStyle(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	appCanvas(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	dashedBorders(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	statesApart(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	productArithmetic(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	for (name in listOf("s55-shared-plan-entries", "state-groups")) planApart(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")), name)
	factoredRuntimeImage(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	stateGroups(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")), "state-groups", 16)
	stateGroups(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")), "state-groups-stacked", 16)
	factoredRows(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	outlines(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	boxShadows(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	shadowStretches()
	paddingBoxes()
	textLines(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	systemFonts(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	sheetStyles(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	cornerRadii()
	sharedPlanEntries(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	routeFiles(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	rowStyles(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	rowPressedStyles(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	runtimeImages(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	selectArrows(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	slottedSelectArrows(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	checkboxMarks(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	decoderStrictness()
	appNavigationBar()
	styleSlots()
	rehostedStacking(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	sameLayout(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	flattenedInline(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	rowFlattenedInline(File(System.getProperty("markless.fixtures") ?: error("set -Dmarkless.fixtures")))
	planTexts()
	emptyRowText()
	cookieJar()
	innerListRows()
	planPerAssignment()
	val dirs = args.map(::File)
	for (d in dirs) if (File(d, "scroll").isDirectory) scrollVectors(d)
	val files = dirs.flatMap { d -> d.listFiles { f -> f.name.endsWith(".json") }?.sortedBy { it.name } ?: error("no vector directory $d") }
	if (files.isEmpty()) { println("FAIL no conformance vectors in ${args.joinToString()}"); failures++ }
	for (f in files) try { runVector(f) } catch (e: Exception) { failures++; println("FAIL ${f.name}: $e") }
	files.firstOrNull { it.name == "counter.json" }?.let(::readerLeftOut)
	for (d in dirs) File(d, "readers/row-slot-case.json").takeIf { it.isFile }?.let(::rowSlotCase)
	println("$passes passed, $failures failed")
	exitProcess(if (failures == 0) 0 else 1)
}
