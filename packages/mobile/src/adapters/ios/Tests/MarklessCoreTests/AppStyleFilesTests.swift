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
	// Each interaction level's tables are the route file's own text, the same JSON as the whole export's.
	let tables = { (style: StyleExport) in try style.interaction.map { try JSONSerialization.jsonObject(with: Data($0.tables.utf8)) as! NSObject } }
	var levels = 0
	for (k, pattern) in app.patterns.enumerated() {
		let route = try #require(try app.route(pattern))
		let (a, b) = (try tables(route), try tables(try #require(whole[pattern])))
		#expect(a == b, "\(pattern)")
		let file = String(decoding: try #require(files["markless/styles/\(k).json"]), as: UTF8.self)
		#expect(route.interaction.allSatisfy { file.contains($0.tables) }, "\(pattern)")
		levels += a.count
	}
	#expect(levels > 0)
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

/// An app style as the build ships it (`nativeAppStyleFiles` in app-style.ts): `<name>.files.json` holds each file's text.
private func shipped(_ name: String) throws -> (index: Data, files: [String: Data]) {
	let data = try Data(contentsOf: try #require(Bundle.module.url(forResource: "Fixtures/\(name).files", withExtension: "json")))
	let root = try object(data)
	let files = try #require(root["files"] as? [String: String]).mapValues { Data($0.utf8) }
	let index = try #require(root["index"] as? String)
	return (try #require(files[index]), files)
}

@Test(arguments: ["s55-shared-plan-entries", "state-groups"])
func aPlanInItsOwnFileIsSentToDragonAsTheWholeAppStylesPlan(name: String) throws {
	let (index, files) = try shipped(name)
	#expect(files.keys.contains { $0.hasSuffix(".plan.json") })
	let app = try StyleExport.openApp(index) { try #require(files[$0]) }
	let url = try #require(Bundle.module.url(forResource: "Fixtures/\(name).native-app-style", withExtension: "json"))
	let whole = try StyleExport.decodeApp(try Data(contentsOf: url))
	// A plan as Dragon lays it out: each entry with its variant's layout tree in place of its number, however the build numbers variants.
	let json = { (text: String) throws -> NSDictionary in
		var plan = try object(Data(text.utf8))
		if let variants = plan.removeValue(forKey: "variants") as? [Any], let entries = plan["assignments"] as? [[String: Any]] {
			plan["assignments"] = try entries.map { entry in
				var entry = entry
				entry["variant"] = variants[try #require(entry["variant"] as? Int)]
				return entry
			}
		}
		return NSDictionary(dictionary: plan)
	}
	for pattern in app.patterns {
		let got = try #require(try app.route(pattern))
		let want = try #require(whole[pattern])
		let (gotSent, wantSent) = (try #require(got.sentPlan), try #require(want.sentPlan))
		#expect(try json(gotSent.text).isEqual(try json(wantSent.text)), "\(pattern)")
		let variants = try (try object(Data(gotSent.text.utf8))["variants"] as? [Any] ?? []).map { try JSONSerialization.data(withJSONObject: $0, options: .sortedKeys) }
		#expect(Set(variants).count == variants.count, "\(pattern): each layout variant is written once")
		#expect(got.planEntries == want.planEntries && got.planSameLayout == want.planSameLayout, "\(pattern)")
		#expect(Array(got.inlineBoxes) == Array(want.inlineBoxes), "\(pattern)")
		guard let gp = got.groupedPlan, let wp = want.groupedPlan else {
			#expect(got.groupedPlan == nil && want.groupedPlan == nil)
			continue
		}
		// The build renumbers a factored page's combinations (productByArithmetic): a combination is matched by its state values.
		let key = { (e: StyleExport, a: Int) in e.values(of: a).sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value.jsonText)" }.joined(separator: ",") }
		let wanted = Dictionary(want.next.indices.map { (key(want, $0), $0) }, uniquingKeysWith: { a, _ in a })
		for n in got.next.indices {
			let a = try #require(wanted[key(got, n)])
			#expect(gp.entries(ofEntry: n) == wp.entries(ofEntry: a), "\(pattern) combination \(n)")
			#expect(try json(gp.plan(ofEntry: n)).isEqual(try json(wp.plan(ofEntry: a))), "\(pattern) combination \(n)")
		}
		#expect(gp.line == wp.line)
	}
	var short = files
	let file = try #require(files.keys.first { $0.hasSuffix(".plan.json") })
	short[file] = files[file]!.prefix(files[file]!.count / 2)
	let refused = try StyleExport.openApp(index) { try #require(short[$0]) }
	#expect(throws: PayloadError.self) { for pattern in refused.patterns { _ = try refused.route(pattern) } }
}

private func withReach(_ reach: Any?) throws -> Data {
	var root = try object(try fixture())
	var targets = try #require(root["targets"] as? [String: Any])
	var ios = try #require(targets["ios"] as? [String: Any])
	ios["planReach"] = reach
	targets["ios"] = ios
	root["targets"] = targets
	return try JSONSerialization.data(withJSONObject: root)
}

@Test func aMacBuildsPlanReachIsTheAppsAndAPhoneBuildHasNone() throws {
	let reach: [String: Any] = ["densities": [1, 2], "widths": ["min": 320, "max": 2560], "heights": ["min": 320, "max": 1600]]
	let mac = try StyleExport.openApp(try withReach(reach)) { _ in throw PayloadError(path: "style", reason: "no files") }
	#expect(mac.reach == PlanReach(densities: [1, 2], widths: 320...2560, heights: 320...1600))
	#expect(try StyleExport.openApp(try fixture()) { _ in Data() }.reach == nil)
	let backwards: [String: Any] = ["densities": [1, 2], "widths": ["min": 2560, "max": 320], "heights": ["min": 320, "max": 1600]]
	#expect(throws: PayloadError.self) { try StyleExport.openApp(try withReach(backwards)) { _ in Data() } }
	#expect(throws: PayloadError.self) { try StyleExport.openApp(try withReach(["densities": []])) { _ in Data() } }
}

@Test func aMouseReadsAsAFinePointerThatHoversAndAFingerAsACoarseOneThatDoesNot() {
	#expect(StylePointer.touch.readings == "\"coarse\",false,true,false,false")
	#expect(StylePointer.mouse.readings == "\"fine\",true,false,true,true")
}
