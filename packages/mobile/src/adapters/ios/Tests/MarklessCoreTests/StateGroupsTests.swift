import Foundation
@testable import MarklessCore
import Testing

// Factored states (dragon.native-style-export/2): Dragon's groups fixture, whose page, state:a, state:b and branch-site:0 tables
// the host combines. Every entry (each combination, then its interaction states) must be what Dragon's reference composes
// (state-groups.expected.json, from packages/mobile/src/harness/state-groups-fixture.ts): values, root paint, nodes, plan, names.

private func fixture(_ name: String) throws -> Data {
	try Data(contentsOf: try #require(Bundle.module.url(forResource: "Fixtures/\(name)", withExtension: "json")))
}

private func object(_ value: JSONValue) -> [String: JSONValue] {
	guard case let .object(fields) = value else { return [:] }
	return Dictionary(fields, uniquingKeysWith: { a, _ in a })
}

private func array(_ value: JSONValue?) -> [JSONValue] {
	guard case let .array(items)? = value else { return [] }
	return items
}

/// The plan a factored page's layout reads, as Dragon's harness makes it: the plan sent once holding only the entries its line names.
private func laidPlan(_ sent: SentPlan, _ line: [String: JSONValue]) throws -> JSONValue {
	let plan = try JSONValue.parse(Data(sent.text.utf8))
	guard case let .object(fields) = plan else { return plan }
	let all = array(object(plan)["assignments"])
	let named = try array(line["entries"]).map { entry -> JSONValue in
		guard case let .number(n) = entry, all.indices.contains(Int(n)) else { throw PayloadError(path: "entries", reason: "\(entry.jsonText) is no entry of the plan sent") }
		return all[Int(n)]
	}
	return .object(fields.map { ($0.0, $0.0 == "assignments" ? .array(named) : $0.1) })
}

private func color(_ value: JSONValue?) -> RGBA? {
	guard let value, case .object = value else { return nil }
	let c = object(value)
	let n = { (key: String) -> Double in if case let .number(v)? = c[key] { return v } else { return .nan } }
	return RGBA(r: n("r"), g: n("g"), b: n("b"), alpha: n("alpha"))
}

/// A node as text, its lines cleared: the expected nodes omit them.
private func described(_ n: StyleNode) -> String {
	var node = StyleNode(
		id: n.id, parent: n.parent, isText: n.isText, isAnonymous: n.isAnonymous, text: n.text, frame: n.frame, borderWidths: n.borderWidths,
		writes: n.writes, borderOps: n.borderOps, scrollRange: n.scrollRange, lines: nil)
	node.selectArrow = n.selectArrow
	node.checkboxMarks = n.checkboxMarks
	node.textAreaLines = n.textAreaLines
	return String(reflecting: node)
}

private func stateGroups(_ name: String, combinations: Int) throws {
	let expected = object(try JSONValue.parse(try fixture("\(name).expected")))
	let pool = array(expected["nodes"])
	let entries = array(object(try #require(expected["ios"]))["entries"]).map(object)
	let exportData = try fixture("\(name).native-style")
	let exportJSON = object(try JSONValue.parse(exportData))
	let iosTarget = object(object(exportJSON["targets"] ?? .null)["ios"] ?? .null)
	let planEntries = array(object(iosTarget["plan"] ?? .null)["assignments"])
	#expect(!planEntries.isEmpty)
	// Each expected entry's nodes decoded as a /0 page's, so the host's nodes are compared by value.
	let wantNodes = try entries.map { e in
		let nodes = JSONValue.array(array(e["nodes"]).map { n -> JSONValue in
			guard case let .number(k) = n else { return .null }
			return pool[Int(k)]
		})
		let plain = "{\"schema\":\"dragon.native-style-export/0\",\"units\":\(try #require(exportJSON["units"]).jsonText),\"fonts\":[],\"targets\":{\"ios\":{\"backend\":\"uikit\",\"viewport\":{\"width\":402,\"height\":778},\"dpr\":3,\"nodes\":\(nodes.jsonText)}}}"
		return try StyleExport.decode(Data(plain.utf8)).assignments[0].nodes.map(described)
	}
	for (what, got) in [
		("\(name)'s export", try StyleExport.decode(exportData)),
		("\(name)'s app style", try #require(try StyleExport.decodeApp(try fixture("\(name).native-app-style"))["/"])),
	] {
		#expect(got.assignments.count == entries.count, "\(what): one entry per combination and interaction state")
		#expect(got.next.count == combinations, "\(what): \(combinations) combinations of the four tables")
		if name.hasSuffix("stacked") {
			let layered = got.assignments.contains { a in
				a.nodes.filter { n in n.writes.contains { if case .paintOrder = $0 { return true } else { return false } } }.count >= 3
			}
			#expect(layered, "\(what): a combination with three layer items, which sort by layer and z-index")
		}
		let groupedPlan = try #require(got.groupedPlan)
		var bad = 0
		var first = ""
		for (k, e) in entries.enumerated() {
			let a = got.assignments[k]
			let values = Dictionary(object(try #require(e["values"])).map { ($0.key, NativeValue(json: $0.value)) }, uniquingKeysWith: { a, _ in a })
			let sent = array(object(try JSONValue.parse(Data(groupedPlan.plan(ofEntry: k).utf8)))["assignments"]).map(\.jsonText)
			let wantParts = array(e["parts"]).map { p -> String in
				guard case let .number(i) = p else { return "" }
				return planEntries[Int(i)].jsonText
			}
			let names = object(try #require(e["names"])).mapValues { v -> String in if case let .string(s) = v { return s } else { return "" } }
			let nodes = a.nodes.map(described)
			let problem: String? =
				if a.values.count != values.count || !a.values.allSatisfy({ key, v in values[key].map { $0.strictlyEquals(v) } ?? false }) {
					"values \(a.values) != \(values)"
				} else if got.values(of: k).count != values.count || !got.values(of: k).allSatisfy({ key, v in values[key].map { $0.strictlyEquals(v) } ?? false }) {
					"values without composing \(got.values(of: k)) != \(values)"
				} else if a.canvas != color(e["canvas"]) || a.body != color(e["bodyBackground"]) {
					"root paint \(String(describing: a.canvas))/\(String(describing: a.body))"
				} else if nodes != wantNodes[k] {
					"nodes \(zip(nodes, wantNodes[k]).first { $0 != $1 }.map { "\($0.0)\n  !=\n\($0.1)" } ?? "\(nodes.count) != \(wantNodes[k].count)")"
				} else if sent != wantParts {
					"plan entries differ"
				} else if got.planNames[k] != names {
					"names \(got.planNames[k]) != \(names)"
				} else { nil }
			if let problem {
				bad += 1
				if first.isEmpty { first = "entry \(k): \(problem)" }
			}
		}
		#expect(bad == 0, "\(what): \(bad) of \(entries.count) entries differ from Dragon's reference; \(first)")
		#expect(groupedPlan.line == ",\"groups\":[0,0,0]", "\(what): a factored page's layout line names each group's entry")
		// Each entry's band twins, read from the state program, are every assignment whose values differ from its only in the band.
		#expect(got.states.contains { $0.key == StyleBands.state }, "\(what): the fixture has @media bands")
		for k in got.assignments.indices {
			let values = got.values(of: k)
			let alike = Set(got.next.indices.filter { a in
				got.values(of: a).allSatisfy { key, value in key == StyleBands.state || values[key].map { $0.strictlyEquals(value) } ?? false }
			}).union([k])
			#expect(got.bandTwins(of: k) == alike, "\(what): entry \(k)'s band twins")
			// A page area that can select only one band lays out only the twin in it, besides the entry and its assignment.
			for band in 0..<(got.bands?.bands.count ?? 0) {
				let inBand = alike.filter { a in
					a == k || a == got.assignmentOf(entry: k) || got.values(of: a)[StyleBands.state]?.strictlyEquals(.number(Double(band))) == true
				}
				#expect(got.bandTwins(of: k, in: [band]) == inBand, "\(what): entry \(k)'s band twins in band \(band)")
			}
		}
	}
}

@Test func factoredStatesComposeAsDragonsReference() throws {
	try stateGroups("state-groups", combinations: 16)
}

@Test func eachCombinationsInteractionStatesFollowTheCombinationsInOrder() throws {
	for name in ["state-groups", "state-groups-arithmetic"] {
		let style = try StyleExport.decode(try fixture("\(name).native-style"))
		#expect(style.interaction.count == style.next.count, "\(name)")
		#expect(style.interaction.flatMap(\.entries) == Array(style.next.count..<style.assignments.count), "\(name)")
	}
}

@Test func factoredLayerItemsRestackPerCombination() throws {
	try stateGroups("state-groups-stacked", combinations: 16)
}

@Test func aFactoredEntrysRuntimeImageIsPlacedAtItsContentBoxAsAnUngroupedOnesIs() throws {
	let u = dragonLayoutUnitsPerPx
	let image: [String: Any] = [
		"kind": "runtime-image", "fit": "cover", "position": [["kind": "percent", "value": 50], ["kind": "percent", "value": 50]], "layer": true,
		"pixelated": false, "absent": NSNull(), "key": "dragonRuntimeImage", "content": ["x": 30 * u, "y": 40 * u, "width": 60 * u, "height": 20 * u],
	]
	var root = try JSONSerialization.jsonObject(with: try fixture("state-groups.native-style")) as! [String: Any]
	var targets = root["targets"] as! [String: Any]
	var ios = targets["ios"] as! [String: Any]
	var groups = ios["groups"] as! [[String: Any]]
	groups[0]["assignments"] = (groups[0]["assignments"] as! [[String: Any]]).map { assignment in
		var assignment = assignment
		assignment["nodes"] = (assignment["nodes"] as! [[String: Any]]).map { node in
			guard node["id"] as? String == "h1" else { return node }
			var node = node
			node["writes"] = (node["writes"] as! [[String: Any]]) + [image]
			return node
		}
		return assignment
	}
	ios["groups"] = groups
	targets["ios"] = ios
	root["targets"] = targets
	let style = try StyleExport.decode(try JSONSerialization.data(withJSONObject: root))
	let h1 = try #require(try style.assignments.element(0).nodes.first { $0.id == "h1" })
	let place = try #require(h1.runtimeImagePlace)
	#expect(place.content == Frame(x: 30, y: 40, width: 60, height: 20))
}

@Test func aFactoredStateLaidOutFromAPlanEntryThePlanHasNotIsRefusedByNameWhenRead() throws {
	var root = try JSONSerialization.jsonObject(with: try fixture("state-groups.native-style")) as! [String: Any]
	var targets = root["targets"] as! [String: Any]
	var ios = targets["ios"] as! [String: Any]
	let entries = (((ios["plan"] as! [String: Any])["assignments"]) as! [Any]).count
	var groups = ios["groups"] as! [[String: Any]]
	var interaction = groups[0]["interaction"] as! [String: Any]
	var levels = interaction["levels"] as! [[String: Any]]
	// The last entry's last state: only combinations past the first reach it.
	var plans = levels[levels.count - 1]["planAssignments"] as! [Int]
	plans[plans.count - 1] = entries
	levels[levels.count - 1]["planAssignments"] = plans
	interaction["levels"] = levels
	groups[0]["interaction"] = interaction
	ios["groups"] = groups
	targets["ios"] = ios
	root["targets"] = targets
	// The build refuses such a file where it writes it; a phone refuses the entry it reads, not the whole page at open.
	let style = try StyleExport.decode(try JSONSerialization.data(withJSONObject: root))
	#expect(throws: Never.self) { _ = try style.assignments.element(0) }
	let error = #expect(throws: PayloadError.self) {
		for entry in 0..<style.assignments.count { _ = try style.assignments.element(entry) }
	}
	#expect(error?.reason == "table 1's entry 3 is laid out from a plan entry the plan does not have")
}

@Test func aFactoredEntryLaysOutFromEachTablesPlanEntry() throws {
	let style = try StyleExport.decode(try fixture("state-groups.native-style"))
	var lines: [String] = []
	var sent: [SentPlan] = []
	#expect(throws: PayloadError.self) {
		try style.laidOut(width: 402, height: 778, scale: 3, layout: { sent.append($0); lines.append($1); return "[\"error\"]" }, entries: [5])
	}
	let line = object(try JSONValue.parse(Data(try #require(lines.first).utf8)))
	#expect(line["assignment"] == .number(0))
	#expect(line["groups"] == .array([.number(0), .number(0), .number(0)]))
	// The line holds no plan: Dragon keeps the one sent once, which holds every plan entry, and the line names the entry's.
	#expect(line["plan"] == nil)
	let whole = object(try JSONValue.parse(Data(try #require(sent.first).text.utf8)))
	#expect(array(whole["assignments"]).count == style.groupedPlan?.entryCount)
	let plan = object(try laidPlan(try #require(sent.first), line))
	#expect(array(plan["assignments"]).count == 4)
	#expect(array(plan["groups"]).map { object($0)["first"] } == [.number(1), .number(2), .number(3)])
	#expect(try laidPlan(try #require(sent.first), line).jsonText == (try JSONValue.parse(Data(try #require(style.groupedPlan).plan(ofEntry: 5).utf8))).jsonText)
	#expect(throws: PayloadError.self) { try style.laidOut(width: 402, height: 778, scale: 3, layout: { _, _ in "" }) }
}

// A list's rows on a factored page (factored-rows.native-style.json: Dragon's rows example with a page state beside the row's
// h5#class): each row is laid out from the entry, at its own combination, of the table that owns its boxes.
@Test func aFactoredPagesRowTakesItsOwningTablesEntry() throws {
	let data = try fixture("factored-rows.native-style")
	let style = try StyleExport.decode(data)
	let grouped = try #require(style.groupedPlan)
	let repeatList = try #require(style.planRepeats.first)
	#expect(style.planRepeats.count == 1)
	let rowState = try #require(style.states.firstIndex { $0.key == "h5#class" })
	let pageState = try #require(style.states.firstIndex { $0.key == "h7#class" })
	// The table that owns the row's boxes: 0 the page's, else 1 + the plan group whose boxes it is.
	let target = object(object(object(try JSONValue.parse(data))["targets"] ?? .null)["ios"] ?? .null)
	let planGroups = array(object(target["plan"] ?? .null)["groups"])
	let owner = 1 + (planGroups.firstIndex { array(object($0)["owned"]).contains(.string(repeatList.template[0])) } ?? -1)
	#expect(owner > 0, "a plan group owns the row's boxes")
	let entriesOf = { (plan: JSONValue?) in array(object(plan ?? .null)["assignments"]).map(\.jsonText) }
	let planOf = { (entry: Int) throws in entriesOf(try JSONValue.parse(Data(grouped.plan(ofEntry: entry).utf8))) }
	let tables = try planOf(0).count
	var beyond = 0
	var laidRows = 0
	var shown = -1
	for c in style.next.indices {
		var lines: [(plan: SentPlan, line: String)] = []
		let rows = { (a: Int) throws -> [String: [LaidOutRow]] in
			[repeatList.id: [("a", 0), ("b", 1), ("c", 1)].map { LaidOutRow(key: $0.0, assignment: style.next[a][rowState][$0.1], texts: ["h6:text0": $0.0]) }]
		}
		_ = try? style.laidOut(width: 402, height: 778, scale: 3, layout: { _, _ in "[\"error\"]" }, rows: rows, rowsLayout: { lines.append(($0, $1)); return "[\"error\"]" }, entries: [c])
		guard lines.count == 1 else { continue }
		let line = object(try JSONValue.parse(Data(lines[0].line.utf8)))
		let got = entriesOf(try laidPlan(lines[0].plan, line))
		let page = try planOf(c)
		#expect(Array(got.prefix(tables)) == page,"combination \(c): the page's entries come first, as before")
		#expect(line["groups"]?.jsonText == String(grouped.line.drop { $0 != ":" }.dropFirst()), "combination \(c): the line names each group's first entry")
		#expect(Set(got).count == got.count, "combination \(c): each entry is sent once")
		let listed = array(object(try #require(array(line["rows"]).first))["rows"]).map(object)
		if !listed.isEmpty { shown = c }
		for row in listed {
			guard case let .number(n)? = row["assignment"] else { Issue.record("combination \(c): a row with no assignment"); continue }
			let at = Int(n)
			let reached = style.next[c][rowState][row["key"] == .string("a") ? 0 : 1]
			let want = try planOf(reached)[owner]
			#expect(got.indices.contains(at) && got[at] == want,"combination \(c) row \(row["key"]?.jsonText ?? ""): laid out from the owning table's entry at the row's combination")
			if at >= tables { beyond += 1 }
			laidRows += 1
		}
	}
	#expect(laidRows > 0, "a factored page lays out its rows")
	#expect(beyond > 0, "a row in another state of its table is laid out from an entry sent after the page's")
	// A row that reaches another value of the page's h7#class: its states change a table that does not own its boxes.
	do {
		_ = try style.laidOut(width: 402, height: 778, scale: 3, layout: { _, _ in "[\"error\"]" }, rows: { a in
			[repeatList.id: [0, 1].map { LaidOutRow(key: "r\($0)", assignment: style.next[a][pageState][$0], texts: [:]) }]
		}, rowsLayout: { _, _ in "[\"error\"]" }, entries: [shown])
		Issue.record("a row whose states change a table that does not own its boxes was laid out")
	} catch let e as PayloadError {
		#expect(e.reason.contains("which does not own the row's boxes"), "refused for: \(e.reason)")
	}
}

// The groups fixture with its product written as arithmetic by the build (productByArithmetic in app-style.ts): every entry,
// transition and plan entry is the one the stored tables give, the combinations renumbered as mixed-radix numbers.
@Test func aProductWrittenAsArithmeticGivesTheStoredTablesEntries() throws {
	let tables = try StyleExport.decode(try fixture("state-groups.native-style"))
	let got = try StyleExport.decode(try fixture("state-groups-arithmetic.native-style"))
	#expect(got.next.count == tables.next.count && got.assignments.count == tables.assignments.count)
	let key = { (e: StyleExport, a: Int) in e.values(of: a).sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value.jsonText)" }.joined(separator: ",") }
	let old = Dictionary(tables.next.indices.map { (key(tables, $0), $0) }, uniquingKeysWith: { a, _ in a })
	let map = got.next.indices.map { old[key(got, $0)] ?? -1 }
	#expect(!map.contains(-1) && Set(map).count == map.count)
	guard !map.contains(-1) else { return }
	#expect(map[got.initial] == tables.initial)
	for n in got.next.indices {
		let a = map[n]
		#expect(try got.assignments.element(n).nodes.map(described) == tables.assignments.element(a).nodes.map(described), "combination \(n)")
		#expect(got.planNames[n] == tables.planNames[a], "combination \(n)")
		#expect(try got.groupedPlan?.plan(ofEntry: n) == tables.groupedPlan?.plan(ofEntry: a), "combination \(n)")
		#expect(got.next[n].map { $0.map { map[$0] } } == tables.next[a], "combination \(n)")
	}
	var text = String(decoding: try fixture("state-groups-arithmetic.native-style"), as: UTF8.self)
	text = text.replacingOccurrences(of: "\"entries\":[", with: "\"entries\":[99,")
	#expect(throws: PayloadError.self) { try StyleExport.decode(Data(text.utf8)) }
}

@Test func aProductWrittenAsArithmeticNamesTheFirstCombinationWithGivenValues() throws {
	let got = try StyleExport.decode(try fixture("state-groups-arithmetic.native-style"))
	for n in got.next.indices {
		let values = got.values(of: n)
		let digits = got.states.map { state in state.domain.firstIndex { $0.strictlyEquals(values[state.key]!) }! }
		let first = got.next.indices.first { a in got.states.allSatisfy { got.values(of: a)[$0.key]!.strictlyEquals(values[$0.key]!) } }
		#expect(got.next.combination(digits: digits) == first, "combination \(n)")
	}
	#expect(try StyleExport.decode(try fixture("state-groups.native-style")).next.combination(digits: [0]) == nil)
}

@Test func aProductTooLargeToNumberOrNamingNoIntegerIsRefusedNotTrappedOn() throws {
	let tables = { (text: String) in try Reader(JSONValue.parse(Data(text.utf8)), at: "tables") }
	#expect(throws: PayloadError.self) { try ProductArithmetic(try tables("[]"), radix: Array(repeating: 2, count: 63), tableSizes: []) }
	#expect(throws: PayloadError.self) { try ProductArithmetic(try tables(#"[{"states":[1e100],"entries":[0,0]}]"#), radix: [2], tableSizes: [1]) }
	#expect(throws: PayloadError.self) { try ProductArithmetic(try tables(#"[{"states":[0],"entries":[0,1e100]}]"#), radix: [2], tableSizes: [1]) }
	#expect(try ProductArithmetic(try tables(#"[{"states":[0],"entries":[0,0]}]"#), radix: [2], tableSizes: [1]).count == 2)
}
