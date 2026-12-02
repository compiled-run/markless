import Foundation
@testable import MarklessCore
import MarklessMobile
import Testing

// Each entry resolve builds when it is read must equal the entry built with every other at resolve, whatever order the reads come in.
// MARKLESS_LAZY_RESOLVE_APPS adds built apps: colon-separated folders holding markless/payload.json, markless/style.json and its route files;
// MARKLESS_LAZY_RESOLVE_ROUTE keeps one route, MARKLESS_LAZY_RESOLVE_SKIP drops comma-separated ones, and MARKLESS_LAZY_RESOLVE_MAX
// compares that many evenly spaced entries of a larger page, its start and the comma-separated MARKLESS_LAZY_RESOLVE_ENTRIES.

private let environment = ProcessInfo.processInfo.environment
private let onlyRoute = environment["MARKLESS_LAZY_RESOLVE_ROUTE"]
private let skippedRoutes = Set((environment["MARKLESS_LAZY_RESOLVE_SKIP"] ?? "").split(separator: ",").map(String.init))
private let sampleCap = environment["MARKLESS_LAZY_RESOLVE_MAX"].flatMap { Int($0) }
private let alsoEntries = (environment["MARKLESS_LAZY_RESOLVE_ENTRIES"] ?? "").split(separator: ",").compactMap { Int($0) }

private struct App {
	let name: String
	let payload: NativeAppPayload
	let route: (String) throws -> StyleExport?
}

private func fixtureApps() throws -> [App] {
	let folder = try #require(Bundle.module.url(forResource: "Fixtures", withExtension: nil))
	let files = try FileManager.default.contentsOfDirectory(atPath: folder.path)
	return try files.filter { $0.hasSuffix(".native-app-style.json") }.sorted().compactMap { file in
		let name = String(file.dropLast(".native-app-style.json".count))
		guard files.contains("\(name).payload.json") else { return nil }
		guard case let .app(payload) = try NativePayload.decode(try Data(contentsOf: folder.appendingPathComponent("\(name).payload.json"))) else { return nil }
		let styles = try StyleExport.decodeApp(try Data(contentsOf: folder.appendingPathComponent(file)))
		return App(name: name, payload: payload, route: { styles[$0] })
	}
}

private func builtApps() throws -> [App] {
	let folders = (ProcessInfo.processInfo.environment["MARKLESS_LAZY_RESOLVE_APPS"] ?? "").split(separator: ":").map(String.init)
	return try folders.map { folder in
		let root = URL(fileURLWithPath: folder)
		guard case let .app(payload) = try NativePayload.decode(try Data(contentsOf: root.appendingPathComponent("markless/payload.json"))) else {
			throw PayloadError(path: folder, reason: "not an app payload")
		}
		let style = try StyleExport.openApp(try Data(contentsOf: root.appendingPathComponent("markless/style.json"))) { file in
			try Data(contentsOf: root.appendingPathComponent(file))
		}
		return App(name: folder, payload: payload, route: style.route)
	}
}

private func sameBody(_ a: (frame: Frame, color: RGBA)?, _ b: (frame: Frame, color: RGBA)?) -> Bool {
	a?.frame == b?.frame && a?.color == b?.color
}

/// The entries of one layout, built in order as the eager resolve did, against another's read in reverse; `chunk` entries at a
/// time from fresh layouts, so a page with tens of thousands of entries never holds them all.
private func compare(_ resolve: () throws -> StyleLayout, payload: [NativeNode], at place: String, chunk: Int = 4096) throws -> Int {
	let clock = ContinuousClock.now
	let first = try resolve()
	let count = first.assignments.count
	let sampled = sampleCap.map { count > $0 } ?? false
	let indices = sampled
		? Array(Set(stride(from: 0, to: count, by: count / sampleCap!)).union([first.start]).union(alsoEntries.filter { $0 < count })).sorted()
		: Array(0..<count)
	let template = { (id: String) in id.firstIndex(of: "@").map { String(id[..<$0]) } ?? id }
	// What the eager answer to clipsPastBordersInAnyEntry reads of each entry: the boxes that clip, and, where any does, every styled box.
	var ids: Set<String> = []
	var clipping: [(clips: Set<String>, styled: Set<String>)] = []
	for lo in stride(from: 0, to: indices.count, by: chunk) {
		let range = indices[lo..<min(lo + chunk, indices.count)]
		let eager = try resolve()
		let built = try range.map { k in
			(styles: try eager.assignments.element(k), canvas: try eager.canvases.element(k), body: try eager.bodies.element(k), extent: try eager.extents.element(k))
		}
		let lazy = try resolve()
		#expect(lazy.assignments.count == count && lazy.canvases.count == count && lazy.bodies.count == count && lazy.extents.count == count)
		for (offset, k) in range.enumerated().reversed() {
			let entry = built[offset]
			#expect(try lazy.assignments.element(k) == entry.styles, "\(place): entry \(k)'s styles")
			#expect(try lazy.canvases.element(k) == entry.canvas, "\(place): entry \(k)'s canvas")
			#expect(sameBody(try lazy.bodies.element(k), entry.body), "\(place): entry \(k)'s body")
			#expect(try lazy.extents.element(k) == entry.extent, "\(place): entry \(k)'s extent")
			#expect(lazy.pageScrolls[k] == eager.pageScrolls[k], "\(place): entry \(k)'s page scroll")
			#expect(lazy.pageSticky[k] == eager.pageSticky[k], "\(place): entry \(k)'s sticky boxes")
		}
		for entry in built {
			ids.formUnion(entry.styles.keys)
			let clips = Set(entry.styles.compactMap { $0.value.childClip != nil ? $0.key : nil })
			if !clips.isEmpty { clipping.append((clips, Set(entry.styles.keys))) }
		}
	}
	// As `($0[id] ?? $0[template])?.childClip != nil` over every entry's styles; a sample can only show the entries that do.
	for id in ids.sorted() {
		let eagerClips = clipping.contains { $0.styled.contains(id) ? $0.clips.contains(id) : $0.clips.contains(template(id)) }
		let lazyClips = first.clipsPastBordersInAnyEntry(id, template: template(id))
		#expect(sampled ? !eagerClips || lazyClips : lazyClips == eagerClips, "\(place): \(id) clips past its borders")
	}
	for node in payload where !sampled && !ids.contains(node.id) {
		#expect(!first.clipsPastBordersInAnyEntry(node.id, template: node.id), "\(place): \(node.id) has no style")
	}
	print("lazy resolve: \(place): \(indices.count) of \(count) entries compared in \(ContinuousClock.now - clock)")
	let again = try resolve()
	#expect(again.start == first.start && again.styles == first.styles)
	#expect(again.interaction.map(\.entries) == first.interaction.map(\.entries))
	#expect(again.interaction.map(\.addresses) == first.interaction.map(\.addresses))
	#expect(again.interaction.map(\.tables) == first.interaction.map(\.tables))
	#expect(again.interaction.map(\.rows) == first.interaction.map(\.rows))
	return indices.count
}

/// Each route of `app`, light and dark, and each resting height of its sheets: the entries compared.
private func compareApp(_ app: App) throws -> Int {
	var compared = 0
	for route in app.payload.routes where (onlyRoute.map { $0 == route.pattern } ?? true) && !skippedRoutes.contains(route.pattern) {
		guard let style = try app.route(route.pattern) else { continue }
		let page = route.page
		let runtime = NativeRuntime(
			payload: page, scriptHost: NativeScriptHost(engine: { try JavaScriptCoreEngine() }, seed: { String(repeating: "0", count: 64) }))
		// As the host's first layout: with Dragon's plan the texts are laid out then, so none is checked against the build's.
		let texts = style.plan == nil ? try runtime.texts() : []
		for dark in [false, true] {
			let place = "\(app.name) \(route.pattern)\(dark ? " dark" : "")"
			let resolve = { try style.resolve(for: page, initialTexts: texts, value: runtime.value(of:), arm: runtime.styleArm(of:), dark: dark) }
			compared += try compare(resolve, payload: page.nodes, at: place)
			for sheet in style.sheets {
				let heights = {
					try style.resolveSheet(sheet.node, for: page, initialTexts: try runtime.texts(), value: runtime.value(of:), arm: runtime.styleArm(of:), dark: dark)
				}
				for (index, height) in try heights().enumerated() {
					compared += try compare({ try heights()[index].layout }, payload: page.nodes, at: "\(place) sheet \(sheet.node) at \(height.snapPoint)")
				}
			}
		}
	}
	return compared
}

@Test func eachEntryReadLaterEqualsTheEntryResolvedWithAllOthersInTheFixtureApps() throws {
	let apps = try fixtureApps()
	#expect(apps.count > 5)
	var compared = 0
	for app in apps { compared += try compareApp(app) }
	#expect(compared > 0)
}

@Test(.enabled(if: ProcessInfo.processInfo.environment["MARKLESS_LAZY_RESOLVE_APPS"] != nil))
func eachEntryReadLaterEqualsTheEntryResolvedWithAllOthersInTheBuiltApps() throws {
	// Dragon's band lookup is linked only on the phone; the band picks the starting entry, and every entry is compared anyway.
	StyleBands.library = { _ in "[\"ok\",[[\"0000000000000000\",\"0000000000000000\",\"0000000000000000\"]]]" }
	defer { StyleBands.library = nil }
	for app in try builtApps() {
		let compared = try compareApp(app)
		print("lazy resolve: \(app.name): \(compared) entries compared")
		#expect(compared > 0, "\(app.name): no entry compared")
	}
}
