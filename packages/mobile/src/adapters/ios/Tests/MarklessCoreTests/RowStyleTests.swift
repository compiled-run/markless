import Foundation
@testable import MarklessCore
import Testing

// The S21 rung's app style and payload as the harness builds them (proofs/s21-styled-rows, Dragon branch cw/markless-rows).
private func fixture(_ name: String) throws -> Data {
	try Data(contentsOf: try #require(Bundle.module.url(forResource: "Fixtures/\(name)", withExtension: "json")))
}

private func notes() throws -> (StyleExport, NativeViewPayload) {
	let styles = try StyleExport.decodeApp(try fixture("s21-styled-rows.native-app-style"))
	guard case let .app(app) = try NativePayload.decode(try fixture("s21-styled-rows.payload")) else { throw PayloadError(path: "fixture", reason: "not an app") }
	return (try #require(styles["/"]), try #require(app.routes.first { $0.pattern == "/" }).page)
}

@Test func aPageWithStyledRowsStartsAtTheTemplatesOwnRowState() throws {
	let (style, page) = try notes()
	let runtime = NativeRuntime(payload: page)
	let layout = try style.resolve(for: page, initialTexts: try runtime.texts(), value: runtime.value(of:), arm: runtime.styleArm(of:))
	#expect(layout.stateCells.contains("h5#class"))
}

@Test func eachRowTakesTheAssignmentItsOwnClassReaches() throws {
	let (style, page) = try notes()
	let runtime = NativeRuntime(payload: page)
	let layout = try style.resolve(for: page, initialTexts: try runtime.texts(), value: runtime.value(of:), arm: runtime.styleArm(of:))
	let rows = try #require(try style.shownRows(page, runtime: runtime)(layout.start)["repeat:0"])
	#expect(rows.map(\.key) == ["a", "b"])
	// The template is laid out at the first value the class lists, `note pinned`: row b's.
	#expect(rows[1].assignment == layout.start)
	#expect(rows[0].assignment != layout.start)
	#expect(rows[1].texts["h6:text0"] == "Call the plumber about the kitchen tap before Friday")
}

// The page is laid out again for its rows only when their inputs moved: read twice with no journal between they are equal and
// give the same rows; adding a note moves them.
@Test func theRowsInputsMoveOnlyWithTheRows() throws {
	let (style, page) = try notes()
	let runtime = NativeRuntime(payload: page)
	let layout = try style.resolve(for: page, initialTexts: try runtime.texts(), value: runtime.value(of:), arm: runtime.styleArm(of:))
	let before = try RowInputs(runtime)
	#expect(try RowInputs(runtime) == before)
	#expect(try style.shownRows(page, inputs: before)(layout.start) == style.shownRows(page, runtime: runtime)(layout.start))
	_ = try runtime.dispatch(NativeAction(event: .activate, host: "h7"))
	let after = try RowInputs(runtime)
	#expect(after != before)
	#expect(try style.shownRows(page, inputs: after)(layout.start)["repeat:0"]?.count == 3)
}

// The S23 rung's: each size's aria-pressed is a comparison with the picked size, so its row state lists "true" and "false".
@Test func aRowsPressedStateFollowsAComparison() throws {
	let styles = try StyleExport.decodeApp(try fixture("s23-styled-row-pressed.native-app-style"))
	guard case let .app(app) = try NativePayload.decode(try fixture("s23-styled-row-pressed.payload")) else { throw PayloadError(path: "fixture", reason: "not an app") }
	let style = try #require(styles["/"])
	let page = try #require(app.routes.first { $0.pattern == "/" }).page
	let runtime = NativeRuntime(payload: page)
	let layout = try style.resolve(for: page, initialTexts: try runtime.texts(), value: runtime.value(of:), arm: runtime.styleArm(of:))
	let rows = try #require(try style.shownRows(page, runtime: runtime)(layout.start)["repeat:0"])
	#expect(rows.map(\.key) == ["Small", "Medium", "Large"])
	// The template is laid out pressed, the first value the comparison gives: the picked Medium's row.
	#expect(rows.map { $0.assignment == layout.start } == [false, true, false])
}

// Each row's copy takes its nodes from the row's own assignment: a row in another state wears that state's writes.
@Test func aRowsCopyTakesItsOwnAssignmentsNodes() throws {
	let frame = #"{"x":0,"y":0,"width":10,"height":10}"#
	let nodes = { (red: Int) in
		#"[{"id":"h0","parent":null,"kind":"element","native":"DragonBoxView","text":null,"frame":\#(frame),"borderWidths":null,"writes":[]},"# +
			#"{"id":"h1","parent":"h0","kind":"element","native":"DragonBoxView","text":null,"frame":\#(frame),"borderWidths":null,"writes":[{"kind":"background-color","color":{"r":\#(red),"g":0,"b":0,"alpha":255},"key":"backgroundColor"}]},"# +
			#"{"id":"h2","parent":"h1","kind":"element","native":"DragonBoxView","text":null,"frame":\#(frame),"borderWidths":null,"writes":[{"kind":"background-color","color":{"r":\#(red),"g":0,"b":0,"alpha":255},"key":"backgroundColor"}]}]"#
	}
	let export = #"{"schema":"dragon.native-style-export/1","units":"device px; frames relative to the parent box","fonts":[],"targets":{"ios":{"backend":"uikit","viewport":{"width":100,"height":100},"dpr":2,"# +
		#""states":[{"key":"s","domain":[false,true]}],"initial":0,"next":[[[0,1]],[[0,1]]],"assignments":[{"values":{"s":false},"nodes":\#(nodes(10))},{"values":{"s":true},"nodes":\#(nodes(200))}],"# +
		#""plan":{"version":"dragon.markless-plan/1"},"planRepeats":[{"id":"repeat:0","parent":"h0","template":["h1"]}]}}}"#
	let style = try StyleExport.decode(Data(export.utf8))
	let hex = { (v: Double) -> String in
		let digits = String(v.bitPattern, radix: 16)
		return "\"" + String(repeating: "0", count: 16 - digits.count) + digits + "\""
	}
	let box = "[\(hex(0)),\(hex(0)),\(hex(10)),\(hex(10))]"
	let laidBoxes = ["h0", "h1@a", "h2@a", "h1@b", "h2@b"].map { "[\"\($0)\",\(box),null,null,null,null]" }.joined(separator: ",")
	let answer = "[\"ok\",[\(hex(0)),\(hex(0)),\(hex(0)),\(hex(0))],[\(laidBoxes)]]"
	let rows: (Int) throws -> [String: [LaidOutRow]] = { _ in
		["repeat:0": [LaidOutRow(key: "a", assignment: 0, texts: [:]), LaidOutRow(key: "b", assignment: 1, texts: [:])]]
	}
	let laid = try style.laidOut(width: 100, height: 100, scale: 2, layout: { _, _ in answer }, rows: rows, rowsLayout: { _, _ in answer }, entries: [0])
	let writes = { (id: String) throws -> String in "\(try #require(laid.assignments[0].nodes.first { $0.id == id }).writes)" }
	let own = { (a: Int, id: String) throws -> String in "\(try #require(style.assignments[a].nodes.first { $0.id == id }).writes)" }
	for id in ["h1", "h2"] {
		#expect(try writes("\(id)@a") == own(0, id))
		#expect(try writes("\(id)@b") == own(1, id))
	}
	#expect(try own(0, "h1") != own(1, "h1"))
}

// A row's text its item empties has no box, as on the web: Dragon's layout gives it none, and the row's other boxes keep theirs.
@Test func aRowsEmptiedTextHasNoBox() throws {
	let frame = #"{"x":0,"y":0,"width":10,"height":10}"#
	let export = #"{"schema":"dragon.native-style-export/1","units":"device px; frames relative to the parent box","fonts":[],"targets":{"ios":{"backend":"uikit","viewport":{"width":100,"height":100},"dpr":2,"states":[],"initial":0,"next":[[]],"assignments":[{"values":{},"nodes":["# +
		#"{"id":"h0","parent":null,"kind":"element","native":"DragonBoxView","text":null,"frame":\#(frame),"borderWidths":null,"writes":[]},{"id":"h1","parent":"h0","kind":"element","native":"DragonBoxView","text":null,"frame":\#(frame),"borderWidths":null,"writes":[]},{"id":"h1:text0","parent":"h1","kind":"text","native":"DragonTextView","text":"x","frame":\#(frame),"borderWidths":null,"writes":[]}]}],"# +
		#""plan":{"version":"dragon.markless-plan/1"},"planRepeats":[{"id":"repeat:0","parent":"h0","template":["h1"]}]}}}"#
	let style = try StyleExport.decode(Data(export.utf8))
	let hex = { (v: Double) -> String in
		let digits = String(v.bitPattern, radix: 16)
		return "\"" + String(repeating: "0", count: 16 - digits.count) + digits + "\""
	}
	let box = "[\(hex(0)),\(hex(0)),\(hex(10)),\(hex(10))]"
	let answer = "[\"ok\",[\(hex(0)),\(hex(0)),\(hex(0)),\(hex(0))],[[\"h0\",\(box),null,null,null,null],[\"h1@a\",\(box),null,null,null,null],[\"h1@b\",\(box),null,null,null,null],[\"h1:text0@b\",\(box),null,null,null,null]]]"
	let rows: (Int) throws -> [String: [LaidOutRow]] = { _ in
		["repeat:0": [LaidOutRow(key: "a", assignment: 0, texts: ["h1:text0": ""]), LaidOutRow(key: "b", assignment: 0, texts: ["h1:text0": "Milk"])]]
	}
	let laid = try style.laidOut(width: 100, height: 100, scale: 2, layout: { _, _ in answer }, rows: rows, rowsLayout: { _, _ in answer })
	let nodes = laid.assignments[0].nodes
	#expect(nodes.first { $0.id == "h1:text0@a" }?.frame == nil)
	#expect(nodes.first { $0.id == "h1@a" }?.frame != nil)
	#expect(nodes.first { $0.id == "h1:text0@b" }?.frame != nil)
	#expect(nodes.first { $0.id == "h1:text0@b" }?.text == "Milk")
	// An assignment that lays out as a shared plan entry sends that entry, for the page and its rows, and copies its own nodes.
	var shared = style
	shared.planEntries = [5]
	var sent: [String] = []
	let relaid = try shared.laidOut(width: 100, height: 100, scale: 2, layout: { _, _ in answer }, rows: rows, rowsLayout: { _, line in sent.append(line); return answer })
	let line = try Reader(JSONValue.parse(Data(try #require(sent.first).utf8)), at: "line")
	#expect(Int(try line.field("assignment").number()) == 5)
	#expect(try line.field("rows").array()[0].field("rows").array().map { Int(try $0.field("assignment").number()) } == [5, 5])
	#expect(relaid.assignments[0].nodes.first { $0.id == "h1:text0@b" }?.text == "Milk")
}

// A list inside a list's row (Dragon's `in`): the rows line sends the inner list once per outer row, hung from that row's copy
// of its parent, empty rows included; its copies are `<id>@<outer>@<inner>`, hung from the outer row's copy of the parent.
@Test func anInnerListIsLaidOutInEachOuterRow() throws {
	let frame = #"{"x":0,"y":0,"width":10,"height":10}"#
	let node = { (id: String, parent: String?) in
		#"{"id":"\#(id)","parent":\#(parent.map { "\"\($0)\"" } ?? "null"),"kind":"element","native":"DragonBoxView","text":null,"frame":\#(frame),"borderWidths":null,"writes":[]}"#
	}
	let nodes = [node("h0", nil), node("h1", "h0"), node("h2", "h1"), node("h3", "h2")].joined(separator: ",")
	let export = #"{"schema":"dragon.native-style-export/1","units":"device px; frames relative to the parent box","fonts":[],"targets":{"ios":{"backend":"uikit","viewport":{"width":100,"height":100},"dpr":2,"states":[],"initial":0,"next":[[]],"assignments":[{"values":{},"nodes":[\#(nodes)]}],"# +
		#""plan":{"version":"dragon.markless-plan/1"},"planRepeats":[{"id":"repeat:0","parent":"h0","template":["h1"]},{"id":"repeat:1","parent":"h2","template":["h3"],"in":"repeat:0"}]}}}"#
	let style = try StyleExport.decode(Data(export.utf8))
	#expect(style.planRepeats.map(\.in) == [nil, "repeat:0"])
	let hex = { (v: Double) -> String in
		let digits = String(v.bitPattern, radix: 16)
		return "\"" + String(repeating: "0", count: 16 - digits.count) + digits + "\""
	}
	let box = "[\(hex(0)),\(hex(0)),\(hex(10)),\(hex(10))]"
	let laidBoxes = ["h0", "h1@a", "h2@a", "h3@a@x", "h3@a@y", "h1@b", "h2@b"].map { "[\"\($0)\",\(box),null,null,null,null]" }.joined(separator: ",")
	let answer = "[\"ok\",[\(hex(0)),\(hex(0)),\(hex(0)),\(hex(0))],[\(laidBoxes)]]"
	let rows: (Int) throws -> [String: [LaidOutRow]] = { _ in
		[
			"repeat:0": [LaidOutRow(key: "a", assignment: 0, texts: [:]), LaidOutRow(key: "b", assignment: 0, texts: [:])],
			"repeat:1@a": [LaidOutRow(key: "x", assignment: 0, texts: [:]), LaidOutRow(key: "y", assignment: 0, texts: [:])],
			"repeat:1@b": [],
		]
	}
	var sent: [String] = []
	let laid = try style.laidOut(width: 100, height: 100, scale: 2, layout: { _, _ in answer }, rows: rows, rowsLayout: { _, line in
		sent.append(line)
		return answer
	})
	let line = try #require(sent.first)
	let lists = try #require((try JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any])?["rows"] as? [[String: Any]])
	#expect(lists.map { $0["parent"] as? String } == ["h0", "h2@a", "h2@b"])
	#expect(lists.map { ($0["rows"] as? [[String: Any]])?.map { $0["key"] as? String } } == [["a", "b"], ["x", "y"], []])
	let parent = { (id: String) in laid.assignments[0].nodes.first { $0.id == id }?.parent }
	#expect(parent("h3@a@x") == "h2@a")
	#expect(parent("h2@a") == "h1@a")
	#expect(parent("h1@b") == "h0")
	#expect(laid.assignments[0].nodes.first { $0.id == "h3@b@x" } == nil)
}
