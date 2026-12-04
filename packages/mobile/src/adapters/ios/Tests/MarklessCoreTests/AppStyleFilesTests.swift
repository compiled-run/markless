import Foundation
@testable import MarklessCore
import Testing

// The S55 rung's app style, built at a Dragon whose ungrouped export shares the plan entry of interaction states that lay out alike.
private func fixture() throws -> Data {
	try Data(contentsOf: try #require(Bundle.module.url(forResource: "Fixtures/s55-shared-plan-entries.native-app-style", withExtension: "json")))
}

private func object(_ data: Data) throws -> [String: Any] { try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any]) }

/// The fixture as the harness ships it: an index naming each route's file, and the files.
private func split() throws -> (index: Data, files: [String: Data]) {
	var root = try object(try fixture())
	var targets = try #require(root["targets"] as? [String: Any])
	var ios = try #require(targets["ios"] as? [String: Any])
	let routes = try #require(ios["routes"] as? [[String: Any]])
	var files: [String: Data] = [:]
	ios["routes"] = try routes.enumerated().map { k, route -> [String: Any] in
		let file = "markless/styles/\(k).json"
		files[file] = try JSONSerialization.data(withJSONObject: route)
		return ["pattern": route["pattern"]!, "file": file]
	}
	targets["ios"] = ios
	root["targets"] = targets
	return (try JSONSerialization.data(withJSONObject: root), files)
}

@Test func anInteractionStateLaysOutAsThePlanEntryItsLevelNames() throws {
	let style = try #require(try StyleExport.decodeApp(try fixture())["/"])
	let states = style.interaction.flatMap(\.entries)
	#expect(!states.isEmpty)
	#expect(Set(states.map { style.planEntries[$0] }).count < states.count)
	#expect(style.planNames.count == style.assignments.count)
	#expect(style.inlineBoxes.isEmpty || style.inlineBoxes.count == style.assignments.count)
	for k in states {
		var sent: String?
		_ = try? style.laidOut(width: 402, height: 778, scale: 3, layout: { _, line in sent = line; return "[\"error\"]" }, entries: [k])
		let line = try Reader(JSONValue.parse(Data(try #require(sent).utf8)), at: "line")
		#expect(Int(try line.field("assignment").number()) == style.planEntries[k])
	}
}

@Test func aStateNamingAnAssignmentsOwnPlanEntryIsRefused() throws {
	var root = try object(try fixture())
	var targets = try #require(root["targets"] as? [String: Any])
	var ios = try #require(targets["ios"] as? [String: Any])
	var routes = try #require(ios["routes"] as? [[String: Any]])
	var interaction = try #require(routes[0]["interaction"] as? [String: Any])
	var levels = try #require(interaction["levels"] as? [[String: Any]])
	var planned = try #require(levels[0]["planAssignments"] as? [Int])
	planned[0] = 0
	levels[0]["planAssignments"] = planned
	interaction["levels"] = levels
	routes[0]["interaction"] = interaction
	ios["routes"] = routes
	targets["ios"] = ios
	root["targets"] = targets
	#expect(throws: PayloadError.self) { try StyleExport.decodeApp(try JSONSerialization.data(withJSONObject: root)) }
}

@Test func aRouteInItsOwnFileIsReadOnlyWhenItsScreenAsksAndGivesTheSameStyles() throws {
	let (index, files) = try split()
	var read: [String] = []
	let app = try StyleExport.openApp(index) { file in
		read.append(file)
		return try #require(files[file])
	}
	#expect(app.patterns == ["/", "/notes/[id]"])
	#expect(read.isEmpty)
	let whole = try StyleExport.decodeApp(try fixture())
	let opened = try #require(try app.route("/notes/[id]"))
	#expect(read == ["markless/styles/1.json"])
	_ = try app.route("/notes/[id]")
	#expect(read == ["markless/styles/1.json"])
	let expected = try #require(whole["/notes/[id]"])
	#expect(opened.planEntries == expected.planEntries)
	#expect(opened.assignments.map { $0.nodes.map(\.id) } == expected.assignments.map { $0.nodes.map(\.id) })
	// The split reorders keys; the plan is the same JSON.
	let plan = { (style: StyleExport) in try NSDictionary(dictionary: try object(Data(try #require(style.plan).utf8))) }
	#expect(try plan(opened).isEqual(try plan(expected)))
	#expect(try app.route("/missing") == nil)
}

/// The fixture as the build ships a route whose interaction states sit in their own file, back to back at their offsets.
private func statesApart(clipping: [Int]? = nil) throws -> (index: Data, files: [String: Data]) {
	let (index, files) = try split()
	var out = files
	for (file, data) in files {
		var route = try object(data)
		guard var interaction = route["interaction"] as? [String: Any], var levels = interaction["levels"] as? [[String: Any]] else { continue }
		var bytes = Data()
		var offsets = [0]
		for k in levels.indices {
			let states = try #require(levels[k]["states"] as? [Any])
			for state in states {
				bytes.append(try JSONSerialization.data(withJSONObject: state))
				offsets.append(bytes.count)
			}
			levels[k]["states"] = states.count
		}
		let statesFile = file.replacingOccurrences(of: ".json", with: ".states.json")
		interaction["levels"] = levels
		interaction["states"] = ["file": statesFile, "offsets": offsets]
		route["interaction"] = interaction
		if let clipping { route["clipping"] = clipping }
		out[file] = try JSONSerialization.data(withJSONObject: route)
		out[statesFile] = bytes
	}
	return (index, out)
}

@Test func statesInTheirOwnFileAreReadWhenFirstShownAndGiveTheSameEntries() throws {
	let (index, files) = try statesApart()
	let app = try StyleExport.openApp(index) { try #require(files[$0]) }
	let whole = try StyleExport.decodeApp(try fixture())
	for pattern in app.patterns {
		let opened = try #require(try app.route(pattern))
		let expected = try #require(whole[pattern])
		#expect(opened.assignments.count == expected.assignments.count)
		#expect(opened.interaction.map(\.entries) == expected.interaction.map(\.entries))
		#expect(opened.planEntries == expected.planEntries)
		for k in opened.assignments.indices.reversed() {
			let (a, b) = (try opened.assignments.element(k), try expected.assignments.element(k))
			#expect(a.nodes.map(\.id) == b.nodes.map(\.id) && a.nodes.map(\.frame) == b.nodes.map(\.frame), "\(pattern) entry \(k)")
			#expect(a.values.keys.sorted() == b.values.keys.sorted() && a.canvas == b.canvas && a.body == b.body, "\(pattern) entry \(k)")
		}
	}
}

@Test func statesWhoseOffsetsDoNotSplitTheirFileAreRefused() throws {
	var (index, files) = try statesApart()
	let file = try #require(files.keys.first { $0.hasSuffix(".states.json") })
	files[file] = files[file]! + Data(" ".utf8)
	let app = try StyleExport.openApp(index) { try #require(files[$0]) }
	#expect(throws: PayloadError.self) { for pattern in app.patterns { _ = try app.route(pattern) } }
}

@Test func theBuildsClippingListNamesTheEntriesThePhoneReads() throws {
	let (index, files) = try statesApart(clipping: [0])
	let app = try StyleExport.openApp(index) { try #require(files[$0]) }
	#expect(try app.route("/")?.clippingCandidates == [0])
	let (badIndex, badFiles) = try statesApart(clipping: [100_000])
	let bad = try StyleExport.openApp(badIndex) { try #require(badFiles[$0]) }
	#expect(throws: PayloadError.self) { _ = try bad.route("/") }
}
