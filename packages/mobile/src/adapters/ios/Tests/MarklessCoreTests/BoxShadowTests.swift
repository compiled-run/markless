import Foundation
@testable import MarklessCore
import Testing

// The u122 rung's payload and Dragon's export of it (proofs/u122-box-shadow): an outer, an inset and a rounded spread shadow.
private func fixture(_ name: String) throws -> Data {
	try Data(contentsOf: try #require(Bundle.module.url(forResource: "Fixtures/\(name)", withExtension: "json")))
}

private func shadows(_ edit: (String) -> String = { $0 }) throws -> StyleLayout {
	let payload = try NativeViewPayload.decode(try JSONValue.parse(try fixture("u122-box-shadow.payload")))
	let runtime = NativeRuntime(payload: payload)
	let export = Data(edit(String(decoding: try fixture("u122-box-shadow.native-style"), as: UTF8.self)).utf8)
	return try StyleExport.decode(export).resolve(for: payload, initialTexts: try runtime.texts(), value: runtime.value(of:))
}

@Test func anOuterShadowCarriesItsBoxAndTheBackgroundsBeneathIt() throws {
	let layout = try shadows()
	let outer = try #require(layout.styles["h2"]?.shadow)
	#expect(outer.shadows == [BoxShadow.Shadow(inset: false, x: 0, y: 2, blur: 6, spread: 0, color: RGBA(r: 0, g: 0, b: 0, alpha: 51))])
	#expect(outer.hasOuter && !outer.hasInset)
	#expect(outer.dpr == 3)
	// The page device px border box, snapped from the frame at y 254.625.
	#expect(outer.box.edges == [60, 255, 1146, 402])
	#expect(outer.originY == 254.625)
	#expect(outer.box.background == RGBA(r: 255, g: 255, b: 255, alpha: 255))
	// The white canvas, then main's background; html's and body's transparent writes paint nothing.
	#expect(outer.backdrop.map(\.background) == [RGBA(r: 255, g: 255, b: 255, alpha: 255), RGBA(r: 244, g: 241, b: 234, alpha: 255)])
	#expect(outer.backdrop[1].edges == [0, 0, 1206, 1200])
}

@Test func anInsetShadowAndARoundedSpreadShadow() throws {
	let layout = try shadows()
	let inset = try #require(layout.styles["h3"]?.shadow)
	#expect(inset.hasInset && !inset.hasOuter)
	#expect(inset.shadows.first?.color == RGBA(r: 0, g: 0, b: 0, alpha: 89))
	let rounded = try #require(layout.styles["h4"]?.shadow)
	#expect(rounded.shadows.first?.spread == 3)
	#expect(rounded.box.borders == [6, 6, 6, 6])
	#expect(rounded.box.radii == Array(repeating: BoxShadow.RadiusLength(percent: false, value: 14), count: 8))
	// A box without box-shadow has none.
	#expect(layout.styles["h5"]?.shadow == nil)
}

@Test func theShadowFollowsTheBoxIntoAnotherAssignment() throws {
	let layout = try shadows()
	let short = try #require(layout.assignments[0]["h4"]?.shadow)
	let tall = try #require(layout.assignments[1]["h4"]?.shadow)
	#expect(short.box.edges[3] - short.box.edges[1] == 159)
	#expect(tall.box.edges[3] - tall.box.edges[1] == 456)
	#expect(short != tall)
}

@Test func refusesAShadowWriteWithAnotherKey() throws {
	#expect(throws: PayloadError.self) { try shadows { $0.replacingOccurrences(of: "\"dragonShadow.shadows\"", with: "\"dragonShadow.list\"") } }
}

// The demo apps' card shadow (--shadow: 0 1px 2px, 0 4px 14px) on notes' /new card at dpr 3, over the canvas and body's background.
private let card = [
	BoxShadow.Shadow(inset: false, x: 0, y: 1, blur: 2, spread: 0, color: RGBA(r: 0, g: 0, b: 0, alpha: 15)),
	BoxShadow.Shadow(inset: false, x: 0, y: 4, blur: 14, spread: 0, color: RGBA(r: 0, g: 0, b: 0, alpha: 13)),
]
private let square = [Double](repeating: 0, count: 8)
private let page: [(edges: [Double], radii: [Double])] = [([-1e7, -1e7, 1e7, 1e7], square), ([0, 0, 1206, 2622], square)]

private func stretchOf(
	_ shadows: [BoxShadow.Shadow] = card, edges: [Double] = [60, 230, 1146, 2016], dpr: Double = 3,
	backdrop: [(edges: [Double], radii: [Double])] = page
) -> ShadowStretch? {
	ShadowStretch.plan(edges: edges, radii: [Double](repeating: 42, count: 8), shadows: shadows, dpr: dpr, backdrop: backdrop)
}

@Test func aCardShadowRastersASmallBoxWithTheSameCorners() throws {
	let plan = try #require(stretchOf())
	// The pad each side: radius 42, offset 12, twice the 42 px blur, and 8; the small box is twice that plus the repeated px.
	#expect(plan.edges == [60, 230, 353, 523])
	#expect((plan.x, plan.dx, plan.y, plan.dy) == (206, 793, 376, 1493))
	// The canvas's far edges and body's right and bottom edges move back with the box's.
	#expect(plan.backdrop == [[-1e7, -1e7, 1e7 - 793, 1e7 - 1493], [0, 0, 413, 1129]])
	// Android's 2.625 puts the offsets on eighths, still exact.
	#expect(stretchOf(edges: [53, 201, 1027, 1771], dpr: 2.625) != nil)
}

@Test func aShadowStretchIsRefusedWhereItWouldNotBeExact() {
	func with(_ edit: (BoxShadow.Shadow) -> BoxShadow.Shadow) -> [BoxShadow.Shadow] { card.map(edit) }
	// A spread corner's radii depend on the box's size; an unblurred shadow is a path rounded where it lies.
	#expect(stretchOf(with { .init(inset: false, x: $0.x, y: $0.y, blur: $0.blur, spread: 2, color: $0.color) }) == nil)
	#expect(stretchOf(with { .init(inset: false, x: $0.x, y: $0.y, blur: 0, spread: 0, color: $0.color) }) == nil)
	// An offset that is no short binary fraction in device px, and an edge that is not a whole px.
	#expect(stretchOf(with { .init(inset: false, x: 0.1, y: $0.y, blur: $0.blur, spread: 0, color: $0.color) }) == nil)
	#expect(stretchOf(edges: [60, 230, 1146.5, 2016]) == nil)
	// A 1/256 px offset past 2^16 px needs more than a float's 24 bits; the bound keeps the pad's headroom too.
	#expect(stretchOf(with { .init(inset: false, x: $0.x, y: 1.0 / 256, blur: $0.blur, spread: 0, color: $0.color) }, edges: [0, 0, 1000, 131_072], dpr: 1) == nil)
	#expect(stretchOf(edges: [60, 30_000, 1146, 32_700]) == nil)
	#expect(stretchOf(edges: [60, 20_000, 1146, 22_000]) != nil)
	// Lengths far out of range are refused, not turned into a pad.
	#expect(stretchOf(with { .init(inset: false, x: $0.x, y: $0.y, blur: 1e20, spread: 0, color: $0.color) }) == nil)
	#expect(stretchOf(with { .init(inset: false, x: $0.x, y: $0.y, blur: 1_073_741_824, spread: 0, color: $0.color) }) == nil)
	#expect(ShadowStretch.plan(edges: [60, 230, 1146, 2016], radii: [Double](repeating: 1e20, count: 8), shadows: card, dpr: 3, backdrop: page) == nil)
	#expect(stretchOf(edges: [60, 230, .infinity, 2016]) == nil)
	// A box no larger than twice its corners, and a backdrop edge across the repeated column.
	#expect(stretchOf(edges: [60, 230, 340, 2016]) == nil)
	#expect(stretchOf(backdrop: page + [([500, 0, 1206, 2622], square)]) == nil)
	#expect(stretchOf(backdrop: page + [([0, 0, 1206, 2622], [Double](repeating: 900, count: 8))]) == nil)
	// Inset shadows are not in the outer layer; an inset-only list has no outer layer to stretch.
	#expect(stretchOf(card + [.init(inset: true, x: 0, y: 0, blur: 0, spread: 9, color: RGBA(r: 0, g: 0, b: 0, alpha: 9))]) != nil)
	#expect(stretchOf([.init(inset: true, x: 0, y: 1, blur: 2, spread: 0, color: RGBA(r: 0, g: 0, b: 0, alpha: 9))]) == nil)
}

@Test func aSmallLayerStretchesByRepeatingItsColumnAndRow() {
	// A 3 x 3 layer at page px (10, 20) whose middle column and row repeat twice and once more.
	let plan = ShadowStretch(edges: [], backdrop: [], x: 11, dx: 2, y: 21, dy: 1)
	let small: [UInt8] = (0..<9).flatMap { [UInt8($0), 0, 0, 255] }
	let big = plan.stretch(small, left: 10, top: 20, width: 3, height: 3)
	#expect(stride(from: 0, to: big.count, by: 4).map { big[$0] } == [0, 1, 1, 1, 2, 3, 4, 4, 4, 5, 3, 4, 4, 4, 5, 6, 7, 7, 7, 8])
}
