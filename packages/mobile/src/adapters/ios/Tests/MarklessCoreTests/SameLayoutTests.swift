import Foundation
@testable import MarklessCore
import Testing

// The S49 rung's page (proofs/s49-pressed-focused): pressing the card or focusing the checkbox changes only colours, so Dragon's
// planSameLayout pairs each interaction state with its assignment.
private func s49(sameLayout: String? = nil) throws -> StyleExport {
	var text = String(decoding: try Data(contentsOf: try #require(Bundle.module.url(forResource: "Fixtures/s49-pressed-focused.native-app-style", withExtension: "json"))), as: UTF8.self)
	if let sameLayout { text = text.replacingOccurrences(of: #""planSameLayout":[0,1,0,1]"#, with: #""planSameLayout":"# + sameLayout) }
	return try #require(try StyleExport.decodeApp(Data(text.utf8))["/"])
}

private func hex(_ value: Double) -> String {
	let digits = String(value.bitPattern, radix: 16)
	return "\"" + String(repeating: "0", count: 16 - digits.count) + digits + "\""
}

/// A plan layout answer giving `entry`'s boxes their exported frames moved `dx` device px right.
private func answer(_ style: StyleExport, entry: Int, dx: Double) -> String {
	let nodes = style.assignments[entry].nodes.filter { $0.frame != nil }
	let boxes = nodes.map { node -> String in
		let f = node.frame!
		let widths = node.borderWidths.map { "[\([$0.top, $0.right, $0.bottom, $0.left].map(hex).joined(separator: ","))]" } ?? "null"
		return "[\"\(node.id)\",[\([f.x + dx, f.y, f.width, f.height].map(hex).joined(separator: ","))],\(widths),null,null,null]"
	}
	let marks = nodes.filter(\.drawsCheckbox).map { node in
		"[\"\(node.id)\",\(hex(0)),\(hex(0)),\(hex(39)),false,\(hex(4)),\(hex(0)),\(hex(0)),\(hex(3)),[\(Array(repeating: hex(1), count: 6).joined(separator: ","))],\(hex(3))]"
	}
	let tags = marks.isEmpty ? "" : ",[\"checkbox-marks\",[\(marks.joined(separator: ","))]]"
	return "[\"ok\",[\(hex(0)),\(hex(0)),\(hex(0)),\(hex(0))],[\(boxes.joined(separator: ","))]\(tags)]"
}

@Test func eachInteractionStateLaysOutAsItsAssignment() throws {
	let style = try s49()
	#expect(style.planSameLayout == [0, 1, 0, 1])
	for (a, level) in style.interaction.enumerated() {
		for entry in level.entries { #expect(style.layoutClass(of: entry) == style.layoutClass(of: a)) }
	}
	#expect(style.layoutClass(of: 0) != style.layoutClass(of: 1))
}

@Test func aStateThatLaysOutAsALaidEntryIsMadeFromItsAnswerWithoutADragonCall() throws {
	let style = try s49()
	var calls = 0
	let relaid = try style.laidOut(width: 402, height: 778, scale: 3, layout: { _, _ in calls += 1; return answer(style, entry: 0, dx: 6) }, entries: [0])
	#expect(calls == 1)
	let pressed = style.interaction[0].entries
	#expect(relaid.laidAlike == Set(pressed))
	for entry in pressed {
		let made = relaid.assignments[entry]
		let laid = relaid.assignments[0]
		// The answer's boxes, the state's own look.
		#expect(made.nodes.map(\.frame) == laid.nodes.map(\.frame))
		#expect(made.nodes.map { "\($0.writes)" } == style.assignments[entry].nodes.map { "\($0.writes)" })
	}
	#expect(calls == 1)
	// Shown later at the same inputs, a state is laid out from the answer it shares.
	_ = try style.laidOut(
		width: 402, height: 778, scale: 3, layout: { _, _ in Issue.record("called Dragon for a state that lays out as entry 0"); return "" },
		entries: [pressed[1]], previous: relaid)
}

// Which boxes clip is read from the page's own entries, once per page: resolving a layout makes none of its states.
@Test func aLayoutReadsWhichBoxesClipFromThePageItLaysOut() throws {
	let style = try s49()
	let relaid = try style.laidOut(width: 402, height: 778, scale: 3, layout: { _, _ in answer(style, entry: 0, dx: 6) }, entries: [0])
	#expect(relaid.clippingFound === style.clippingFound)
	#expect(relaid.clippingSource?.count == style.assignments.count)
	let again = try style.laidOut(width: 390, height: 778, scale: 3, layout: { _, _ in answer(style, entry: 1, dx: 2) }, entries: [1], previous: relaid)
	#expect(again.clippingFound === style.clippingFound)
	#expect(again.clippingSource?.count == style.assignments.count)
}

@Test func theLaidExportKeepsNoLayoutCallbackOnceItReturns() throws {
	final class Caller {}
	weak var gone: Caller?
	var relaid: StyleExport?
	let style = try s49()
	do {
		let caller = Caller()
		gone = caller
		relaid = try style.laidOut(width: 402, height: 778, scale: 3, layout: { _, _ in _ = caller; return answer(style, entry: 0, dx: 6) }, entries: [0])
	}
	let laid = try #require(relaid)
	let state = try #require(laid.laidAlike.min())
	// Made from the answer after the layout returned, which no longer holds its caller.
	#expect(try laid.assignments.element(state).nodes.map(\.frame) == laid.assignments.element(0).nodes.map(\.frame))
	#expect(gone == nil)
}

@Test func anEntryWhoseLayoutInputDiffersIsLaidOutByDragon() throws {
	let style = try s49(sameLayout: "[0,1,2,3]")
	var calls = 0
	let layout = { (_: SentPlan, _: String) -> String in calls += 1; return answer(style, entry: 0, dx: 6) }
	let relaid = try style.laidOut(width: 402, height: 778, scale: 3, layout: layout, entries: [0])
	#expect(relaid.laidAlike.isEmpty)
	_ = try style.laidOut(width: 402, height: 778, scale: 3, layout: layout, entries: [style.interaction[0].entries[0]], previous: relaid)
	#expect(calls == 2)
	// At another size an entry's answer is not reused.
	_ = try style.laidOut(width: 390, height: 778, scale: 3, layout: layout, entries: [0], previous: relaid)
	#expect(calls == 3)
}

@Test func planSameLayoutNamesAnEarlierEntryThatLaysOutAsItself() throws {
	#expect(throws: PayloadError.self) { try s49(sameLayout: "[0,1,0]") }
	#expect(throws: PayloadError.self) { try s49(sameLayout: "[0,1,0,2]") }
	#expect(throws: PayloadError.self) { try s49(sameLayout: "[0,2,0,1]") }
	#expect(throws: PayloadError.self) { try s49(sameLayout: "[0,1,0,1.5]") }
}

@Test func aLayoutLineCarriesTheTitlebarAreaOnlyWhenThePageHasOne() throws {
	let style = try s49()
	var lines: [String] = []
	let layout = { (_: SentPlan, line: String) -> String in lines.append(line); return answer(style, entry: 0, dx: 6) }
	_ = try style.laidOut(width: 402, height: 778, scale: 3, layout: layout, entries: [0])
	_ = try style.laidOut(width: 402, height: 778, scale: 3, titlebar: TitlebarArea(x: 78, y: 0, width: 324, height: 38), layout: layout, entries: [0])
	let read = try lines.map { try #require(JSONSerialization.jsonObject(with: Data($0.utf8)) as? [String: Any]) }
	#expect(read.count == 2)
	#expect(read[0]["titlebarArea"] == nil)
	#expect(read[1]["titlebarArea"] as? [String: Double] == ["x": 78, "y": 0, "width": 324, "height": 38])
}
