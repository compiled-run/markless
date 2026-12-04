import Foundation
@testable import MarklessCore
#if canImport(UIKit)
@testable import MarklessMobile
import UIKit
#endif
import Testing

// The S3 rung's app style and payload as the harness builds them (proofs/s3-state-styles, Dragon branch cw/native-app-styles).
private func fixture(_ name: String) throws -> Data {
	try Data(contentsOf: try #require(Bundle.module.url(forResource: "Fixtures/\(name)", withExtension: "json")))
}

private func settings() throws -> (StyleExport, NativeViewPayload) {
	let styles = try StyleExport.decodeApp(try fixture("s3-state-styles.native-app-style"))
	guard case let .app(app) = try NativePayload.decode(try fixture("s3-state-styles.payload")) else { throw PayloadError(path: "fixture", reason: "not an app") }
	let page = try #require(app.routes.first { $0.pattern == "/settings" }).page
	return (try #require(styles["/settings"]), page)
}

@Test func expandsEveryStyledRoute() throws {
	let styles = try StyleExport.decodeApp(try fixture("s3-state-styles.native-app-style"))
	#expect(Set(styles.keys) == ["/", "/settings", "/help"])
	#expect(styles["/"]?.bands == nil)
	#expect(styles["/settings"]?.states.map(\.key) == ["state:on", StyleBands.state])
	#expect(styles["/settings"]?.assignments.count == 4)
}

@Test func theBandFollowsTheAppearance() throws {
	let (style, page) = try settings()
	let runtime = NativeRuntime(payload: page)
	let light = try style.resolve(for: page, initialTexts: try runtime.texts(), value: runtime.value(of:))
	let dark = try style.resolve(for: page, initialTexts: try runtime.texts(), value: runtime.value(of:), dark: true)
	#expect(light.start != dark.start)
	#expect(light.styles["h0"]?.background == RGBA(r: 253, g: 252, b: 249, alpha: 255))
	#expect(dark.styles["h0"]?.background == RGBA(r: 29, g: 27, b: 22, alpha: 255))
	let reached = try light.next(from: light.start, cell: StyleBands.state, value: .number(1))
	#expect(reached == dark.start)
}

@Test func theStartEntryIsTheOneTheResolveStartsIn() throws {
	let (style, page) = try settings()
	let runtime = NativeRuntime(payload: page)
	for dark in [false, true] {
		let layout = try style.resolve(for: page, initialTexts: try runtime.texts(), value: runtime.value(of:), dark: dark)
		#expect(try style.startEntry(for: page, value: runtime.value(of:), dark: dark) == layout.start)
	}
	// A cell's value the tree has not followed yet, as mid-journal: the entry is the one those values select.
	let on = { (cell: String) throws -> NativeValue in cell == "state:on" ? .bool(true) : try runtime.value(of: cell) }
	let moved = try style.resolve(for: page, initialTexts: try runtime.texts(), value: on)
	#expect(try style.startEntry(for: page, value: on) == moved.start)
	#expect(moved.start != (try style.resolve(for: page, initialTexts: try runtime.texts(), value: runtime.value(of:))).start)
}

@Test func theStartEntryIsSearchedOncePerSetOfValues() throws {
	var (style, page) = try settings()
	let runtime = NativeRuntime(payload: page)
	let values = (0..<style.assignments.count).map { style.assignments[$0].values }
	let reads = Counter()
	style.groupedValues = { reads.add(); return values[$0] }
	let on = { (cell: String) throws -> NativeValue in cell == "state:on" ? .bool(true) : try runtime.value(of: cell) }
	let off = try style.startEntry(for: page, value: runtime.value(of:))
	let moved = try style.startEntry(for: page, value: on)
	#expect(off != moved)
	let searched = reads.count
	#expect(try style.startEntry(for: page, value: runtime.value(of:)) == off)
	#expect(try style.startEntry(for: page, value: on) == moved)
	#expect(reads.count == searched)
	#expect(try style.startEntry(for: page, value: runtime.value(of:), dark: true) != off)
	#expect(reads.count > searched)
	#expect(try style.resolve(for: page, initialTexts: try runtime.texts(), value: on).start == moved)
}

private final class Counter: @unchecked Sendable {
	private let lock = NSLock()
	private var reads = 0
	func add() { lock.withLock { reads += 1 } }
	var count: Int { lock.withLock { reads } }
}

@Test func aUiAttributeFollowsItsCell() throws {
	let (style, page) = try settings()
	let runtime = NativeRuntime(payload: page)
	let layout = try style.resolve(for: page, initialTexts: try runtime.texts(), value: runtime.value(of:))
	let cell = try #require(page.cells.first { $0.styled }).id
	let on = try layout.next(from: layout.start, cell: cell, value: .bool(true))
	let status = try #require(page.nodes.first { node in
		if case let .element(_, attributes, _) = node.kind, attributes["class"]?.hasPrefix("status ") == true { return true } else { return false }
	}).id
	#expect(layout.assignments[layout.start][status]?.background == RGBA(r: 233, g: 236, b: 239, alpha: 255))
	#expect(layout.assignments[on][status]?.background == RGBA(r: 42, g: 157, b: 143, alpha: 255))
}

@Test func aWidthBandNeedsThePageSizeAndDragonsLookup() throws {
	let bands = StyleBands(atoms: [StyleAtom(feature: "width", comparisons: [(op: "ge", value: 600, num: 0, den: 0)], keyword: "none")], bands: [[false], [true]])
	#expect(throws: PayloadError.self) { try bands.band(dark: false) }
	#expect(StyleBands.library == nil)
	#expect(throws: PayloadError.self) { try bands.band(dark: false, widthPx: 1206, heightPx: 2334, scale: 3) }
}

// The S5 rung's app style: body's background, light and dark, is each assignment's canvas.
@Test func eachAssignmentCarriesTheCanvasOfItsBand() throws {
	let styles = try StyleExport.decodeApp(try fixture("s5-page-canvas.native-app-style"))
	let paper = RGBA(r: 244, g: 239, b: 230, alpha: 255)
	let night = RGBA(r: 29, g: 27, b: 22, alpha: 255)
	for pattern in ["/", "/notes"] {
		let style = try #require(styles[pattern])
		#expect(style.assignments.count == 2)
		for assignment in style.assignments {
			let dark = try #require(assignment.values[StyleBands.state]).strictlyEquals(.number(1))
			#expect(assignment.canvas == (dark ? night : paper))
		}
	}
}

@Test func refusesATranslucentCanvas() throws {
	var root = try #require(try JSONSerialization.jsonObject(with: try fixture("s5-page-canvas.native-app-style")) as? [String: Any])
	var targets = try #require(root["targets"] as? [String: Any])
	var ios = try #require(targets["ios"] as? [String: Any])
	var routes = try #require(ios["routes"] as? [[String: Any]])
	var assignments = try #require(routes[0]["assignments"] as? [[String: Any]])
	var canvas = try #require(assignments[0]["canvas"] as? [String: Any])
	canvas["alpha"] = 128
	assignments[0]["canvas"] = canvas
	routes[0]["assignments"] = assignments
	ios["routes"] = routes
	targets["ios"] = ios
	root["targets"] = targets
	let changed = try JSONSerialization.data(withJSONObject: root)
	#expect { try StyleExport.decodeApp(changed) } throws: { ($0 as? PayloadError)?.reason == "the canvas is not opaque" }
}

@Test func aRouteWithSlotsNeedsItsPlan() throws {
	var root = try #require(try JSONSerialization.jsonObject(with: try fixture("s5-page-canvas.native-app-style")) as? [String: Any])
	var targets = try #require(root["targets"] as? [String: Any])
	var ios = try #require(targets["ios"] as? [String: Any])
	var routes = try #require(ios["routes"] as? [[String: Any]])
	routes[0]["slots"] = [["id": "slot:h0#0", "initial": 25]]
	routes[0].removeValue(forKey: "plan")
	ios["routes"] = routes
	targets["ios"] = ios
	root["targets"] = targets
	let changed = try JSONSerialization.data(withJSONObject: root)
	#expect { try StyleExport.decodeApp(changed) } throws: {
		($0 as? PayloadError)?.reason == "style values that follow state need Dragon's layout plan, and the export has none"
	}
}

// The Z3 and Z5 rungs' app styles and payloads (proofs/z3-sheet-size, proofs/z5-sheet-state-style): a system sheet's content
// laid out as its own document at each resting height.
private func styledSheet(_ rung: String) throws -> (StyleExport, NativeViewPayload) {
	let styles = try StyleExport.decodeApp(try fixture("\(rung).native-app-style"))
	guard case let .app(app) = try NativePayload.decode(try fixture("\(rung).payload")) else { throw PayloadError(path: "fixture", reason: "not an app") }
	return (try #require(styles["/"]), try #require(app.routes.first).page)
}

@Test func aSheetIsLaidOutAtEachRestingHeight() throws {
	let (style, page) = try styledSheet("z3-sheet-size")
	let sheet = try #require(style.sheets.first)
	#expect(sheet.node == "sheet:component-edge:0")
	#expect(sheet.heights.map(\.snapPoint) == [0.5, 1])
	#expect(sheet.heights.map { [$0.style.viewport.width, $0.style.viewport.height] } == [[402, 435], [402, 778]])
	let runtime = NativeRuntime(payload: page)
	let heights = try style.resolveSheet(sheet.node, for: page, initialTexts: try runtime.texts(), value: runtime.value(of:))
	let footer = try heights.map { try #require($0.layout.styles["h9"]?.frame) }
	#expect(footer[0] != footer[1])
	#expect(footer[0].y + footer[0].height < 435)
	#expect(footer[1].y + footer[1].height > 435)
	let cell = try heights.map { try #require($0.layout.styles["h5"]?.frame).width }
	#expect(cell[0] == cell[1])
	let pageLayout = try style.resolve(for: page, initialTexts: try runtime.texts(), value: runtime.value(of:))
	#expect(pageLayout.styles["h3"] == nil)
	#expect(pageLayout.styles["h0"] != nil)
}

@Test func aUiAttributeInsideASheetFollowsItsCell() throws {
	let (style, page) = try styledSheet("z5-sheet-state-style")
	let runtime = NativeRuntime(payload: page)
	let layout = try #require(try style.resolveSheet("sheet:component-edge:0", for: page, initialTexts: try runtime.texts(), value: runtime.value(of:)).first).layout
	let on = try layout.next(from: layout.start, cell: "state:express", value: .bool(true))
	#expect(layout.assignments[layout.start]["h4"]?.background == RGBA(r: 255, g: 255, b: 255, alpha: 255))
	#expect(layout.assignments[on]["h4"]?.background == RGBA(r: 42, g: 157, b: 143, alpha: 255))
}

@Test func aStyledPageRefusesASheetWithoutStyles() throws {
	let (styled, page) = try styledSheet("z5-sheet-state-style")
	var style = styled
	style.sheets = []
	let runtime = NativeRuntime(payload: page)
	#expect(throws: PayloadError.self) { try style.resolve(for: page, initialTexts: try runtime.texts(), value: runtime.value(of:)) }
}

// The S3 app style with every iOS node moved into the target's pool, each assignment naming its nodes by index.
private func pooledS3(_ edit: (inout [String: Any]) -> Void = { _ in }) throws -> Data {
	var root = try #require(try JSONSerialization.jsonObject(with: try fixture("s3-state-styles.native-app-style")) as? [String: Any])
	var targets = try #require(root["targets"] as? [String: Any])
	var ios = try #require(targets["ios"] as? [String: Any])
	var pool: [Any] = []
	func pooled(_ value: Any) -> Any {
		if let object = value as? [String: Any] {
			var out: [String: Any] = [:]
			for (key, inner) in object {
				if key == "nodes", let nodes = inner as? [Any] {
					out[key] = nodes.map { node in pool.append(node); return pool.count - 1 }
				} else {
					out[key] = pooled(inner)
				}
			}
			return out
		}
		if let array = value as? [Any] { return array.map(pooled) }
		return value
	}
	ios["routes"] = pooled(ios["routes"]!)
	ios["nodes"] = pool
	edit(&ios)
	targets["ios"] = ios
	root["targets"] = targets
	return try JSONSerialization.data(withJSONObject: root)
}

@Test func aTargetsNodePoolDecodesToTheNodesItReplaces() throws {
	let inline = try StyleExport.decodeApp(try fixture("s3-state-styles.native-app-style"))
	let pooled = try StyleExport.decodeApp(try pooledS3())
	#expect(Set(pooled.keys) == Set(inline.keys))
	for (pattern, style) in inline {
		#expect(pooled[pattern]?.assignments.map { $0.nodes.map(\.id) } == style.assignments.map { $0.nodes.map(\.id) })
	}
	let page = try settings().1
	let runtime = NativeRuntime(payload: page)
	let dark = try #require(pooled["/settings"]).resolve(for: page, initialTexts: try runtime.texts(), value: runtime.value(of:), dark: true)
	#expect(dark.styles["h0"]?.background == RGBA(r: 29, g: 27, b: 22, alpha: 255))
}

@Test func aNodeIndexOutsideThePoolIsRefused() throws {
	let data = try pooledS3 { ios in ios["nodes"] = [] }
	#expect(throws: PayloadError.self) { try StyleExport.decodeApp(data) }
}

// Each S3 assignment given one interaction state with its own values: a state is laid out when shown, never as a band twin.
@Test func anAssignmentsBandTwinsAreAssignmentsNotItsInteractionStates() throws {
	var root = try #require(try JSONSerialization.jsonObject(with: try fixture("s3-state-styles.native-app-style")) as? [String: Any])
	var targets = try #require(root["targets"] as? [String: Any])
	var ios = try #require(targets["ios"] as? [String: Any])
	let match: [String: Any] = ["active": [Any](), "focus": NSNull(), "hover": [Any]()]
	ios["routes"] = try #require(ios["routes"] as? [[String: Any]]).map { route in
		var route = route
		let assignments = route["assignments"] as? [Any] ?? []
		route["interaction"] = ["levels": assignments.map { ["tables": [String: Any](), "addresses": [Any](), "states": [$0], "matches": [match]] }]
		return route
	}
	targets["ios"] = ios
	root["targets"] = targets
	let style = try #require(try StyleExport.decodeApp(try JSONSerialization.data(withJSONObject: root))["/settings"])
	let twins = style.bandTwins(of: style.initial)
	#expect(style.assignments.count == 2 * style.next.count)
	#expect(twins.count == 2 && twins.contains(style.initial) && twins.allSatisfy { $0 < style.next.count })
	let pressed = try #require(style.interaction[style.initial].entries.first)
	#expect(style.bandTwins(of: pressed) == twins.union([pressed]))
}

#if canImport(UIKit)
// A sheet lays out only the entries it shows: each resting height's assignment, then the one a cell's change moves it to.
@MainActor @Test func aSheetShowsOneEntryAtEachRestingHeight() throws {
	let (style, page) = try styledSheet("z5-sheet-state-style")
	let runtime = NativeRuntime(payload: page)
	let sheet = "sheet:component-edge:0"
	let heights = try style.resolveSheet(sheet, for: page, initialTexts: try runtime.texts(), value: runtime.value(of:))
	let layout = try style.resolve(for: page, initialTexts: try runtime.texts(), value: runtime.value(of:))
	// Any face will do: the test reads which entries the sheet shows, not how its text is drawn.
	let named = ([layout] + heights.map(\.layout)).flatMap { $0.fontFiles.map(\.id) + Array($0.systemFaces.keys) }
	let faces = Dictionary(named.map { ($0, UIFont.systemFont(ofSize: 17).fontDescriptor) }, uniquingKeysWith: { a, _ in a })
	let tree = try ViewTree(runtime: runtime, layout: layout, sheetLayouts: [sheet: heights], faces: faces, onAction: { _ in })
	#expect(tree.sheetEntries(sheet) == heights.map { [$0.layout.start] })
	try tree.apply([.state(cell: "state:express", value: .bool(true))])
	let on = try heights.map { try $0.layout.next(from: $0.layout.start, cell: "state:express", value: .bool(true)) }
	#expect(on != heights.map(\.layout.start))
	#expect(tree.sheetEntries(sheet) == on.map { [$0] })
}
#endif
