import Foundation

public let dragonStyleExportSchemas = ["dragon.native-style-export/0", "dragon.native-style-export/1", dragonStyleExportGroupsSchema]
private let dragonStyleExportUnits = [
	"device px; frames relative to the parent box",
	"frames and borderWidths in device px, frames relative to the parent box; lengths inside writes in CSS px",
]

public struct RGBA: Hashable, Sendable {
	public let r: Double, g: Double, b: Double, alpha: Double
}

public struct Frame: Equatable, Sendable {
	public let x: Double, y: Double, width: Double, height: Double

	public init(x: Double, y: Double, width: Double, height: Double) {
		self.x = x
		self.y = y
		self.width = width
		self.height = height
	}
}

/// Frames and border widths are device pixels; the lengths inside writes (font size, radius) are CSS pixels.
public enum StyleWrite: Sendable {
	case backgroundColor(RGBA)
	case borderWidths
	case borderStyles([String])
	case borderColors([RGBA])
	case borderRadius([(percent: Bool, value: Double)])
	case font(family: String, size: Double)
	case textColor(RGBA)
	case syntheticBold
	/// `overflow-x` / `overflow-y` `auto` or `scroll`: the box hosts its children in a scroll view over its padding box.
	case scrollContainer(x: Bool, y: Bool)
	/// `scrollbar-width: none`.
	case scrollIndicatorsHidden
	/// Children clipped to the padding box (`overflow` other than visible); a scroll container's scroll view is that clip.
	case paddingBoxClip
	/// `overscroll-behavior: none` on an axis.
	case scrollBounce(x: Bool, y: Bool)
	/// clip-path: inset(): the box and everything in it are clipped to its border box inset by each edge (top, right, bottom, left).
	case clipPathInset([(value: Double, percent: Bool)])
	/// The text a clip-path leaves exposed to the screen reader; a clip does not change accessibility, so nothing to apply.
	case clipText
	/// The box paints in another stacking context's order (Dragon's re-hosting); `host` is that context's node. `layer` and `z`:
	/// only in a factored page's tables, which a combination sorts its layer items by (`composedNodes`).
	case paintOrder(host: String, bucket: Int, rank: Int, layer: String? = nil, z: Double? = nil)
	/// box-shadow: the computed shadows in list order.
	case boxShadow([BoxShadow.Shadow])
	/// `visibility`: visible, hidden or collapse; a box not visible keeps its space and its children, and paints none of its own.
	case visibility(String)
	/// An `<img>` whose src the app sets as it runs: the host draws whatever image loads into its content box, as Chrome does.
	case runtimeImage(RuntimeImage)
	/// A select whose appearance devolves to menulist-button: its drop-down arrow is stroked in this colour, along the path
	/// Dragon's plan layout gives (`StyleNode.selectArrow`).
	case selectArrow(RGBA)
	/// A themed checkbox (`appearance: auto`): drawn in these colours over the marks Dragon's plan layout gives
	/// (`StyleNode.checkboxMarks`), checked or not as the input's live checkedness says.
	case checkbox(CheckboxColors)
	/// `outline`: drawn after its stacking context's flow content, in the view of its paint layer (`Outline.layer`).
	case outline(Outline)
	/// `transform`: the functions and origin as Dragon wrote them, lengths in CSS px; Dragon's translated paint math resolves them at the box size.
	case transform(StyleTransform)
	/// `opacity` below 1 that Dragon pre-composites: the box keeps alpha 1 and shows the group composited over what paints before it.
	case opacityGroup(OpacityGroup)
	/// `opacity` below 1 that the platform composites: the view's alpha is Chrome's alpha byte / 255, its subtree drawn as one group.
	case opacity(Double)
}

/// A transform length: CSS px (`px`), a percentage of the border box (`percent`), or both (`calc`).
public struct TransformLength: Equatable, Sendable {
	public let kind: String
	public let px: Double
	public let percent: Double
}

/// One transform function: `fn` is translate, translateX, translateY, rotate, scale, scaleX or scaleY; `angle` in degrees.
public struct TransformFunction: Equatable, Sendable {
	public let fn: String
	public let x: TransformLength
	public let y: TransformLength
	public let angle: Double
	public let sx: Double
	public let sy: Double
}

public struct StyleTransform: Equatable, Sendable {
	public let functions: [TransformFunction]
	public let originX: TransformLength
	public let originY: TransformLength
}

/// A pre-composited opacity group: its opacity, the box whose background holds it (nil: the canvas), the earlier groups its
/// backdrop shows (Dragon ids), the sticky box it paints after, when there is one, and the earlier paint whose platform capture
/// may differ from the screen (`unstable`).
public struct OpacityGroup: Equatable, Sendable {
	public let opacity: Double
	public let backdrop: String?
	public let painters: [String]
	public let after: String?
	public var unstable: [String] = []
}

/// An outline as Dragon lowers it: its style, width and offset in CSS px, its colour, a 3D style's lighter and darker colours,
/// the box's corner radius lengths (nil: square), and the node whose paint layer paints it.
public struct Outline: Equatable, Sendable {
	public static let styles = ["solid", "double", "dotted", "dashed", "groove", "ridge", "inset", "outset"]
	public let style: String
	public let width: Double
	public let offset: Double
	public let color: RGBA
	public let tones: (light: RGBA, dark: RGBA)?
	public let radii: [(percent: Bool, value: Double)]?
	public let layer: String

	public static func == (a: Outline, b: Outline) -> Bool {
		a.style == b.style && a.width == b.width && a.offset == b.offset && a.color == b.color && a.layer == b.layer
			&& a.tones?.light == b.tones?.light && a.tones?.dark == b.tones?.dark
			&& a.radii?.map(\.percent) == b.radii?.map(\.percent) && a.radii?.map(\.value) == b.radii?.map(\.value)
	}
}

/// Dragon's layout unit, which the runtime-image write's content box counts in: 1/64 px, as Blink's LayoutUnit.
public let dragonLayoutUnitsPerPx = 64.0

/// An `<img>` whose src the app sets as it runs: its object-fit and object-position, whether image-rendering is pixelated, the
/// no-image outline's colour when its src can be absent (nil: it always has one), and its content box at the export's layout,
/// absolute, in Dragon's layout units.
public struct RuntimeImage: Equatable, Sendable {
	/// One axis of object-position: CSS px, or a percent of the room the image leaves.
	public struct Position: Equatable, Sendable {
		public let percent: Bool
		public let value: Double
	}
	public let fit: String
	public let position: [Position]
	public let pixelated: Bool
	public let outline: RGBA?
	public let content: Frame?
	/// The box's height follows its image: the page is laid out again with each decoded image's natural size.
	public var follows: Bool = false
}

/// Where a runtime image is painted from, in absolute device px: its content box, and the origin of its node's frame.
public struct RuntimeImagePlace: Equatable, Sendable {
	public let content: Frame
	public let originX: Double
	public let originY: Double
}

/// A themed checkbox's colours, as Chrome's theme gives them for its accent-color.
public struct CheckboxColors: Equatable, Sendable {
	public let uncheckedBackground: RGBA
	public let uncheckedBorder: RGBA
	public let checkedBackground: RGBA
	public let fill: RGBA
	public let check: RGBA
}

/// A themed checkbox's marks as Dragon's plan layout gives them, in device px from the snapped border box, which sits at
/// `origin` relative to the node's frame: the square (`x`, `y`, `side`), drawn as one fill when `plain`; otherwise its background
/// inset by `backgroundInset` and, unchecked, its border stroked `borderWidth` wide inset by `borderInset`, both rounded by
/// `radius`; checked, the square filled and the open path `check` (three x, y pairs) stroked `checkWidth` wide.
public struct CheckboxMarks: Equatable, Sendable {
	public let originX: Double
	public let originY: Double
	public let x: Double
	public let y: Double
	public let side: Double
	public let plain: Bool
	public let radius: Double
	public let backgroundInset: Double
	public let borderInset: Double
	public let borderWidth: Double
	public let check: [Double]
	public let checkWidth: Double
}

/// A select's drop-down arrow as Dragon's plan layout gives it: an open path of `points` (x, y pairs, the first moved to),
/// stroked `strokeWidth` wide with butt caps and miter joins (limit 4), all in device px from the snapped border box, which
/// sits at `origin` relative to the node's frame.
public struct SelectArrow: Equatable, Sendable {
	public let originX: Double
	public let originY: Double
	public let strokeWidth: Double
	public let points: [Double]
}

/// A dashed or dotted border as Dragon's own native paint draws it (its port of Blink's side painter): operations in device px,
/// with the box's snapped border box at `origin` (relative to the node's frame); `side` names the side whose colour an operation takes.
public struct BorderOps: Equatable, Sendable {
	public struct Op: Equatable, Sendable {
		public let op: String
		public let side: Int
		public let alpha: Double
		public let antialias: Bool
		public let points: [Double]

		public init(op: String, side: Int, alpha: Double, antialias: Bool, points: [Double]) {
			self.op = op
			self.side = side
			self.alpha = alpha
			self.antialias = antialias
			self.points = points
		}
	}
	public let originX: Double
	public let originY: Double
	public let ops: [Op]
}

/// A system face of the export (`system:<role>:<weight>`): the platform's own font, rebuilt as Dragon measured it at build time.
public enum SystemFace: Sendable, Equatable {
	/// `UIFont.systemFont(ofSize:weight:)` at this `UIFont.Weight` value, in the system design named `design` (`default`, `serif`, `monospaced`).
	case system(weight: Double, design: String)
	/// `CTFontCreateWithName` by PostScript name.
	case named(postScriptName: String)
	/// The font Core Text's cascade gives `base` for `text` (`CTFontCreateForString`), which Dragon measured as `postScriptName`.
	indirect case cascade(base: SystemFace, text: String, postScriptName: String)
}

/// Consecutive glyphs of a text line in one face at one size (device px); each x is a pen origin in device px from the node's frame.
public struct GlyphRun: Sendable, Equatable {
	public let face: String
	public let size: Double
	public let glyphs: [UInt16]
	public let xs: [Double]
}

/// One line of a text node as Dragon laid it out: its line box top and baseline in device px from the node's frame, and its runs.
public struct TextLine: Sendable, Equatable {
	public let top: Double
	public let baseline: Double
	public let runs: [GlyphRun]
}

private let transformFunctions = ["translate", "translateX", "translateY", "rotate", "scale", "scaleX", "scaleY"]

public struct StyleNode: Sendable {
	public let id: String
	public let parent: String?
	public let isText: Bool
	public let isAnonymous: Bool
	public let text: String?
	public let frame: Frame?
	public let borderWidths: (top: Double, right: Double, bottom: Double, left: Double)?
	public let writes: [StyleWrite]
	public let borderOps: BorderOps?
	/// Only on a scroll container: its offset range in device px.
	public let scrollRange: ScrollOffsetRange?
	/// Only on a framed text node: its lines as Dragon laid them out, glyph for glyph.
	public let lines: [TextLine]?
	/// Only on a framed node with a runtime-image write, once its place is known.
	public var runtimeImagePlace: RuntimeImagePlace? = nil

	public var runtimeImage: RuntimeImage? {
		for case let .runtimeImage(image) in writes { return image }
		return nil
	}
	/// Only on a select with a `selectArrow` write, once Dragon's plan has laid the page out.
	public var selectArrow: SelectArrow? = nil
	/// Only on a checkbox with a `checkbox` write, once Dragon's plan has laid the page out.
	public var checkboxMarks: CheckboxMarks? = nil
	/// Only on a textarea, once Dragon's plan has laid the page out: the lines its host view lays typed text out by.
	public var textAreaLines: TextAreaLines? = nil

	var drawsSelectArrow: Bool { writes.contains { if case .selectArrow = $0 { return true } else { return false } } }
	var drawsCheckbox: Bool { writes.contains { if case .checkbox = $0 { return true } else { return false } } }

	/// The node with no box: a list's template, which only its rows' copies show.
	func hidden() -> StyleNode {
		StyleNode(
			id: id, parent: parent, isText: isText, isAnonymous: isAnonymous, text: text, frame: nil, borderWidths: nil, writes: writes,
			borderOps: nil, scrollRange: nil, lines: nil)
	}
}

/// A style state of Dragon's export: the cell it follows (by key) and the values it can take.
public struct StyleState: Sendable {
	public let key: String
	public let domain: [NativeValue]

	/// The key names a payload cell when it is the cell's id or ends in `#<cell id>`.
	public func names(_ cell: String) -> Bool { key == cell || key.hasSuffix("#\(cell)") }
}

public let nativeAppStyleVersion = "markless.native-app-style/0"
public let dragonMarklessPlanVersion = "dragon.markless-plan/1"

/// A number of Dragon's plan layout: its IEEE 754 bit pattern as 16 hex digits; arrays of them element by element.
private func planNumbers(_ value: JSONValue) throws -> JSONValue {
	switch value {
	case .array(let items): return .array(try items.map(planNumbers))
	default: return .number(try planNumber(value))
	}
}

extension String {
	fileprivate func leftPadded(_ count: Int) -> String { String(repeating: "0", count: max(0, count - self.count)) + self }
}

func planNumber(_ value: JSONValue) throws -> Double {
	guard case let .string(hex) = value, hex.utf8.count == 16, let bits = UInt64(hex, radix: 16) else {
		throw PayloadError(path: "plan layout", reason: "\(value.jsonText) is not a number's bit pattern")
	}
	return Double(bitPattern: bits)
}

/// Dragon's border operations of a box, as [[origin x, y], [width, height], widths, [[op, side, alpha, antialias, points]]], in the export's shape.
private func planBorderOps(_ reader: Reader) throws -> JSONValue {
	let p = try reader.array()
	guard p.count == 4 else { throw reader.fail("expected origin, size, widths and operations") }
	let origin = try p[0].array().map { try planNumber($0.value) }
	let size = try p[1].array().map { try planNumber($0.value) }
	guard origin.count == 2, size.count == 2 else { throw reader.fail("expected an origin and a size") }
	return .object([
		("origin", .object([("x", .number(origin[0])), ("y", .number(origin[1]))])),
		("size", .object([("width", .number(size[0])), ("height", .number(size[1]))])),
		("widths", try planNumbers(p[2].value)),
		("ops", .array(try p[3].array().map { op in
			let o = try op.array()
			guard o.count == 5 else { throw op.fail("expected op, side, alpha, antialias and points") }
			return .object([("op", o[0].value), ("side", o[1].value), ("alpha", try planNumbers(o[2].value)), ("antialias", o[3].value), ("points", try planNumbers(o[4].value))])
		})),
	])
}

/// One media feature of a sheet's `@media` bands, as Dragon wrote it for the device to evaluate: each comparison is
/// (op, value, num, den) as Dragon's `rt-band` reads it.
public struct StyleAtom: Sendable {
	public let feature: String
	public let comparisons: [(op: String, value: Double, num: Double, den: Double)]
	public let keyword: String
}

/// The part of a hidden title bar that window controls leave free, which `env(titlebar-area-x|y|width|height)` reads, in CSS px from
/// the page's top left. A page without one (a phone, a standard title bar, full screen) reads each name's fallback.
public struct TitlebarArea: Equatable, Sendable {
	public let x: Double, y: Double, width: Double, height: Double

	public init(x: Double, y: Double, width: Double, height: Double) {
		self.x = x
		self.y = y
		self.width = width
		self.height = height
	}

	/// Reads the window's area now; set by a Mac host that can see its window's controls.
	nonisolated(unsafe) public static var reader: (() -> TitlebarArea?)?

	var jsonText: String {
		"{\"x\":\(JSONValue.number(x).jsonText),\"y\":\(JSONValue.number(y).jsonText),\"width\":\(JSONValue.number(width).jsonText),\"height\":\(JSONValue.number(height).jsonText)}"
	}
}

/// The pointing device a page's `@media` reads: a phone's finger (a coarse pointer that does not hover), or a Mac's mouse or
/// trackpad (a fine pointer that hovers).
public enum StylePointer: Sendable {
	case touch, mouse

	/// Dragon's `rt-band` readings of it: the primary pointer, whether it hovers, any coarse, any fine, any hover.
	var readings: String {
		switch self {
		case .touch: return "\"coarse\",false,true,false,false"
		case .mouse: return "\"fine\",true,false,true,true"
		}
	}
}

/// How far an app style's layout plans reach (Dragon's PLAN_REACHES), when its build asked for another reach than the phones':
/// the ratios they hold text for and the page sizes in CSS px they lay out.
public struct PlanReach: Equatable, Sendable {
	public let densities: [Double]
	public let widths: ClosedRange<Double>
	public let heights: ClosedRange<Double>
}

/// The `@media` bands of a page's styles: each band is the truth value of every atom; the state `@env#band` selects one.
public struct StyleBands: Sendable {
	public static let state = "@env#band"
	public let atoms: [StyleAtom]
	public let bands: [[Bool]]

	/// Dragon's translated `runLibraryCase`, which looks a band up by the root's size (`rt-band`); set by a host that links it.
	nonisolated(unsafe) public static var library: ((String) -> String)?

	/// The device's pointer as `pointer`, `hover`, `any-pointer` and `any-hover` read it; a host on a Mac sets `.mouse`.
	nonisolated(unsafe) public static var pointer: StylePointer = .touch

	/// The band of a page area `widthPx` x `heightPx` device px at `scale`: Dragon's own lookup (Chrome's media evaluation)
	/// when any atom reads more than the colour scheme, else the colour scheme alone.
	public func band(dark: Bool, widthPx: Double, heightPx: Double, scale: Double) throws -> Int {
		guard atoms.contains(where: { $0.feature != "prefers-color-scheme" }) else { return try band(dark: dark) }
		guard let library = StyleBands.library else {
			throw PayloadError(path: "style.bands", reason: "@media \(atoms.map(\.feature)) needs Dragon's band lookup, which this host does not link")
		}
		let bits = { (v: Double) in "\"\(String(v.bitPattern, radix: 16).leftPadded(16))\"" }
		let atomsText = atoms.map { atom in
			"[\"\(atom.feature)\",\"\(atom.keyword)\",[\(atom.comparisons.map { "[\"\($0.op)\",\(bits($0.value)),\(bits($0.num)),\(bits($0.den))]" }.joined(separator: ","))]]"
		}.joined(separator: ",")
		let bandsText = bands.map { "[\($0.map { $0 ? "true" : "false" }.joined(separator: ","))]" }.joined(separator: ",")
		let readings = "[\(StyleBands.pointer.readings),false,\(dark)]"
		let line = "[\"rt-band\",[[\(atomsText)],[\(bandsText)]],[[\(bits(widthPx.rounded())),\(bits(heightPx.rounded())),\(bits(scale)),\(readings)]]]"
		let result = try Reader(JSONValue.parse(Data(library(line).utf8)), at: "band lookup").array()
		guard result.count == 2, try result[0].string() == "ok", let size = try result[1].array().first, try size.array().count == 3 else {
			throw PayloadError(path: "band lookup", reason: "Dragon's band lookup failed at \(widthPx) x \(heightPx) px: \(String(decoding: Data(library(line).utf8), as: UTF8.self))")
		}
		let index = try planNumber(try size.array()[2].value)
		guard index >= 0, index < Double(bands.count), index == index.rounded() else { throw PayloadError(path: "band lookup", reason: "band \(index) is not a band") }
		return Int(index)
	}

	/// The band the device is in by the colour scheme alone; an atom of any other feature needs the size (above).
	public func band(dark: Bool) throws -> Int {
		let truth = try atoms.map { atom -> Bool in
			guard atom.feature == "prefers-color-scheme", atom.comparisons.isEmpty else {
				throw PayloadError(path: "style.bands", reason: "the media feature \(atom.feature) needs the page's size")
			}
			switch atom.keyword {
			case "any": return true
			case "dark": return dark
			case "light": return !dark
			default: throw PayloadError(path: "style.bands", reason: "prefers-color-scheme: \(atom.keyword) is not a colour scheme")
			}
		}
		guard let index = bands.firstIndex(of: truth) else {
			throw PayloadError(path: "style.bands", reason: "no band holds the atoms \(truth)")
		}
		return index
	}
}

/// A system sheet's styles: one export per resting height, each laid out in that height's content area.
/// A number the page's styles read while the app runs (a payload slot), with the value Dragon exported the page at.
public struct StyleSlot: Equatable, Sendable {
	public let id: String
	public let initial: Double
	public let integer: Bool
}

/// One assignment's interaction level: Dragon's interaction runtime tables (JSON text for `rt-interaction`), the node each table
/// index names, each address inside a list row with its list (the row template; the state applies to the touched copy), and the
/// entry of each state in the export's assignments.
public struct StyleInteractionLevel: Sendable {
	public let tables: String
	public let addresses: [String]
	public let rows: [String: String]
	public let entries: [Int]
}

public struct SheetStyle: Sendable {
	public let node: String
	public let heights: [(snapPoint: Double, style: StyleExport)]
}

/// One entry of an export: its states' values, its nodes and its root paint.
public typealias StyleAssignment = (values: [String: NativeValue], nodes: [StyleNode], canvas: RGBA?, body: RGBA?)

/// The assignment each set of state values starts a page in, kept: finding it reads every assignment (thousands when factored).
final class StartEntries: @unchecked Sendable {
	/// A state value as `===` compares it; an array or an object, compared by identity, is never kept.
	private enum Key: Hashable {
		case number(UInt64), string([UInt16]), bool(Bool), null

		init?(_ value: NativeValue) {
			switch value {
			case let .number(n): self = .number(n.bitPattern)
			case let .string(s): self = .string(Array(s.utf16))
			case let .bool(b): self = .bool(b)
			case .null: self = .null
			case .array, .object: return nil
			}
		}
	}

	private let lock = NSLock()
	private var found: [[Key]: Int] = [:]

	func entry(for values: [NativeValue], _ search: () -> Int?) -> Int? {
		let keys = values.compactMap(Key.init)
		guard keys.count == values.count else { return search() }
		if let known = lock.withLock({ found[keys] }) { return known }
		guard let start = search() else { return nil }
		lock.withLock { found[keys] = start }
		return start
	}
}

/// Dragon's layout callbacks for one `laidOut`, released when it returns: they may hold its caller.
final class LayoutCalls: @unchecked Sendable {
	private var layout: ((String) -> String)?
	private var rowsLayout: ((String) -> String)?
	/// Whether a rows layout was given, kept after release so a later entry is refused for the same reason.
	let hasRowsLayout: Bool

	init(layout: @escaping (String) -> String, rowsLayout: ((String) -> String)?) {
		self.layout = layout
		self.rowsLayout = rowsLayout
		hasRowsLayout = rowsLayout != nil
	}

	func release() {
		layout = nil
		rowsLayout = nil
	}

	func run(_ line: String, live: Bool) throws -> String {
		guard let call = live ? rowsLayout : layout else {
			throw PayloadError(path: "plan layout", reason: "an entry read after its layout returned has no answer to be made from")
		}
		return call(line)
	}
}

/// One answer of Dragon's plan layout, with the page's scroll range and sticky boxes read from it.
struct LaidAnswer: Sendable {
	let text: String
	let page: ScrollOffsetRange?
	let sticky: [StickyRow]
}

/// A route's `plan` when the build wrote the plan in its own file (`file`): the plan as Dragon's layout is sent it whole, the
/// byte range of its entry list and of each entry, each plan entry's inline boxes, and a factored page's groups' `first` and `owned`.
/// `scan` is the plan as Dragon's build read it, when the build wrote that file (`scan`).
struct PlanFile: Sendable {
	let bytes: Data
	let scan: PlanScan?
	let list: Range<Int>?
	let entries: [Range<Int>]
	let inline: [Set<String>]
	let groups: [(first: Int, owned: [String])]

	init(_ plan: Reader, read: (String) throws -> Data) throws {
		let f = try plan.object(required: ["version", "file"], optional: ["scan", "assignments", "entries", "inlineBoxes", "entryVariants", "groups"])
		let ints = { (key: String) throws -> [Int]? in
			guard f.has(key) else { return nil }
			return try f[key].array().map { n in
				guard let v = Int(exactly: try n.number()) else { throw n.fail("is not a byte offset") }
				return v
			}
		}
		if f.has("scan") {
			let name = try f["scan"].string()
			scan = PlanScan(name: name, bytes: try read(name))
		} else {
			scan = nil
		}
		let read = try read(try f["file"].string())
		bytes = read.startIndex == 0 ? read : Data(read)
		let offsets = try ints("entries") ?? []
		if let l = try ints("assignments") {
			guard l.count == 2 else { throw try f["assignments"].fail("expected the entry list's start and end") }
			let bounds = [l[0]] + offsets + [l[1]]
			guard l[0] >= 0, l[1] <= bytes.count, offsets.count % 2 == 0, zip(bounds, bounds.dropFirst()).allSatisfy({ $0 <= $1 }) else {
				throw plan.fail("the plan's entry ranges are not in order inside its file")
			}
			list = l[0]..<l[1]
		} else {
			guard offsets.isEmpty else { throw plan.fail("plan entries without the plan's entry list") }
			list = nil
		}
		entries = stride(from: 0, to: offsets.count, by: 2).map { offsets[$0]..<offsets[$0 + 1] }
		if f.has("inlineBoxes") {
			let variants = try f["inlineBoxes"].array().map { Set(try $0.array().map { try $0.string() }) }
			guard let of = try ints("entryVariants") else { throw try f["inlineBoxes"].fail("no entryVariants") }
			guard of.count == entries.count else { throw try f["entryVariants"].fail("names \(of.count) plan entries; the plan has \(entries.count)") }
			inline = try of.map { v in
				guard variants.indices.contains(v) else { throw try f["entryVariants"].fail("names variant \(v); the plan has \(variants.count)") }
				return variants[v]
			}
		} else {
			inline = []
		}
		groups = f.has("groups") ? try f["groups"].array().map { g in
			let o = try g.object(["first", "owned"])
			return (Int(try o["first"].number()), try o["owned"].array().map { try $0.string() })
		} : []
	}

	var text: String { String(decoding: bytes, as: UTF8.self) }
	func text(_ range: Range<Int>) -> String { String(decoding: bytes[range], as: UTF8.self) }
}

/// A factored page's plan: its text before the entries sent (`prefix`) and after them (`suffix`), each plan entry's JSON text,
/// the plan entries each entry is laid out from (the page's, then each group's), and its groups' count and boxes.
public struct GroupedPlan: Sendable {
	let prefix: String
	let entryText: @Sendable (Int) -> String
	let suffix: String
	let entryCount: Int
	let wholeText: String?
	let parts: @Sendable (Int) -> [Int]
	let groupCount: Int
	let boxOwner: [String: Int]

	/// The plan holding every plan entry, each group's entries the one after the page's as in `plan(ofEntry:rows:)`.
	public var whole: String { wholeText ?? prefix + (0..<entryCount).map(entryText).joined(separator: ",") + suffix }

	/// A plan read as JSON: `rest` its fields but its entries and groups, `groups` each group's `owned` and `nodes` fields.
	init(rest: String, entries: [String], parts: @escaping @Sendable (Int) -> [Int], groups: [String], boxOwner: [String: Int]) {
		let groupsText = groups.enumerated().map { g, owned in "{\"first\":\(g + 1),\"count\":1,\(owned)}" }.joined(separator: ",")
		prefix = "\(rest.dropLast())\(rest.count > 2 ? "," : "")\"assignments\":["
		suffix = "],\"groups\":[\(groupsText)]}"
		entryText = { entries[$0] }
		entryCount = entries.count
		wholeText = nil
		self.parts = parts
		groupCount = groups.count
		self.boxOwner = boxOwner
	}

	/// The plan file the build wrote, which holds the plan as it is sent whole.
	init(file: PlanFile, parts: @escaping @Sendable (Int) -> [Int], boxOwner: [String: Int]) {
		let list = file.list ?? 0..<0
		prefix = file.text(0..<list.lowerBound)
		suffix = file.text(list.upperBound..<file.bytes.count)
		entryText = { file.text(file.entries[$0]) }
		entryCount = file.entries.count
		wholeText = file.text
		self.parts = parts
		groupCount = file.groups.count
		self.boxOwner = boxOwner
	}

	/// The plan an entry is laid out from: the page's plan entry and each group's, each group's entries the one after the page's,
	/// and then the plan entries its rows are laid out from (`rows`, see `rowEntry`).
	public func plan(ofEntry entry: Int, rows: [Int] = []) -> String {
		prefix + entries(ofEntry: entry, rows: rows).map(entryText).joined(separator: ",") + suffix
	}

	/// The plan entries `plan(ofEntry:rows:)` holds, in order: what a layout names of the plan Dragon is sent once (`whole`).
	public func entries(ofEntry entry: Int, rows: [Int] = []) -> [Int] {
		parts(entry) + rows
	}

	/// What a layout line of a factored page adds after its plan: each group's entry, the one `plan(ofEntry:)` sends it.
	public var line: String { ",\"groups\":[\(Array(repeating: "0", count: groupCount).joined(separator: ","))]" }

	/// The index, in the plan `plan(ofEntry:rows:)` sends for `entry` (whose combination is `combination`), of the plan entry a row
	/// at entry `row` is laid out from: the entry, at the row's combination, of the table that owns the row's `template` boxes. One
	/// the page's entries do not hold is added to `rows`. A row whose states change any other table is refused.
	public func rowEntry(entry: Int, combination: Int, row: Int, template: [String], rows: inout [Int]) throws -> Int {
		if row == entry { return try rowTable(template) }
		return rowEntry(entry: entry, row: row, at: try rowAt(combination: combination, row: row, template: template), sent: parts(entry), rows: &rows)
	}

	/// `rowEntry` from the row's `at` and the plan entries of `entry` before its rows' (`sent`, `parts`).
	public func rowEntry(entry: Int, row: Int, at: RowAt, sent: [Int], rows: inout [Int]) -> Int {
		if row == entry { return at.table }
		if let i = sent.firstIndex(of: at.own) { return i }
		if let i = rows.firstIndex(of: at.own) { return sent.count + i }
		rows.append(at.own)
		return sent.count + rows.count - 1
	}

	/// What `rowEntry` reads of a row at entry `row` of a combination, the same at every entry of it: the table owning its boxes and that table's entry at the row.
	public struct RowAt: Sendable {
		let table: Int
		let own: Int
	}

	public func rowAt(combination: Int, row: Int, template: [String]) throws -> RowAt {
		let table = try rowTable(template)
		let own = parts(row)
		let page = parts(combination)
		if let other = page.indices.first(where: { $0 != table && own[$0] != page[$0] }) {
			throw PayloadError(path: "plan layout", reason: "a row's states change table \(other), which does not own the row's boxes \(template.joined(separator: ", "))")
		}
		return RowAt(table: table, own: own[table])
	}

	private func rowTable(_ template: [String]) throws -> Int {
		let tables = Set(template.map { boxOwner[$0] ?? 0 })
		guard tables.count == 1, let table = tables.first else {
			throw PayloadError(path: "plan layout", reason: "a row's boxes \(template.joined(separator: ", ")) belong to more than one table")
		}
		return table
	}
}

/// One target of a decoded `dragon.native-style-export/0`, `/1` or `/2` file; `/0` reads as one assignment and no states, `/2`
/// as the combinations of its tables, each composed when first read.
public struct StyleExport: Sendable {
	public let fonts: [(id: String, file: String)]
	public private(set) var viewport: (width: Double, height: Double)
	public private(set) var dpr: Double
	public let states: [StyleState]
	public let initial: Int
	/// Every reachable combination of states, each a complete node list, with each state's value in it.
	public private(set) var assignments: LazyList<StyleAssignment>
	/// `next[a][s][v]`: the assignment reached from `a` by setting state `s` to its `v`-th value; -1 when unreachable.
	public let next: NextTable
	let starts = StartEntries()
	/// Why Dragon does not call this target shipping output yet; nil when it is `ready`.
	public let notReady: String?
	/// Only for a sheet with `@media`: its bands, selected by the state `@env#band`.
	public let bands: StyleBands?
	/// Each assignment's page scroll range in device px; nil when Dragon does not decide it (see `pageScrollUndecided`).
	public private(set) var pageScrolls: EntryValues<ScrollOffsetRange?>
	/// POSX-s scroll: each assignment's sticky boxes as Dragon's plan layout wrote them (device px), which `runMarklessSticky` reads back.
	public private(set) var pageSticky = EntryValues<[StickyRow]>(count: 0, fill: [])
	/// Dragon's reason, for this target, when it leaves a page scroll range undecided.
	public private(set) var pageScrollUndecided: String?
	/// Each system sheet's content, laid out as its own document at every resting height (app style files only).
	public var sheets: [SheetStyle] = []
	/// Each system face the export names, by id: the platform font this host draws it with.
	public var systemFaces: [String: SystemFace] = [:]
	/// Dragon's layout plan (`dragon.markless-plan/1`) as JSON text: with it the page lays out at the screen's own size.
	public var plan: String? { didSet { sent = SentPlanCell() } }
	/// The plan Dragon's layout is sent, as Dragon's build read it, when the build wrote that file.
	var planScan: PlanScan? { didSet { sent = SentPlanCell() } }
	/// The plan as Dragon's layout is sent it once (`sentPlan`), made the first time the page is laid out.
	var sent = SentPlanCell()
	/// The plan Dragon's layout is sent once and then lays out from: `plan`, or a factored page's holding every plan entry.
	public var sentPlan: SentPlan? {
		guard let plan else { return nil }
		return sent.plan({ groupedPlan?.whole ?? plan }, scan: planScan)
	}
	/// Per assignment: each Dragon id the plan's geometry names, with the export's id for it (empty: no ids differ).
	public var planNames: LazyList<[String: String]> = []
	/// Per assignment: the Dragon ids of the inline boxes in the plan's layout tree, whose texts and boxes the export parents to
	/// their block container (empty without a plan).
	public var inlineBoxes: LazyList<Set<String>> = []
	/// Per assignment, the plan entry it lays out as; interaction states that lay out alike share one (empty: each its own).
	public var planEntries: [Int] = []
	/// Dragon's `planSameLayout`: per plan entry, the earliest entry of its table whose layout input is the same (empty without it).
	public var planSameLayout: [Int] = []
	/// After `laidOut`: Dragon's answers by layout key, which a later layout at the same inputs reuses.
	var laidAnswers: [String: LaidAnswer] = [:]
	/// After `laidOut`: the entries Dragon did not lay out that lay out as an entry it did, each made from that answer when read.
	public internal(set) var laidAlike: Set<Int> = []
	/// The slots `laidOut` takes values for, in the order it takes them; empty when no style follows a slot.
	public var slots: [StyleSlot] = []
	/// Each list whose rows the phone lays out: the box its rows hang from and the Dragon ids of one row's top boxes, in order.
	public var planRepeats: [PlanRepeat] = []
	/// Dragon's animator tables for the page's transitions and animations (JSON text), which the host runs with the plan.
	public var anim: String?
	/// A factored page with `anim`: the product's combinations (JSON text), each an assignment of the tables, laid out from `plan`.
	public var animCombinations: String?
	/// Per assignment, its interaction states (`:hover`, `:active`, `:focus`): the runtime tables and the entries the states are,
	/// after the assignments in `assignments`, `pageScrolls` and the plan. Empty when the page has none.
	public var interaction: LazyList<StyleInteractionLevel> = []
	/// Only for a factored page: its plan, which lays an entry out from each table's.
	public var groupedPlan: GroupedPlan? { didSet { sent = SentPlanCell() } }
	/// Only for a factored page: every node its tables hold whose writes clip its children (a padding-box clip).
	public var groupClippers: [StyleNode] = []
	/// An entry's state values, read without decoding or composing its nodes; nil reads the entry.
	var entryValues: (@Sendable (Int) -> [String: NativeValue])?
	/// Only for a factored page: the combination an entry belongs to, by arithmetic.
	var groupedAssignment: (@Sendable (Int) -> Int)?
	/// The entries that say which boxes clip their children past their borders: the export's own, also for a layout of it at the
	/// phone's size, which keeps each box's writes and which of its border widths are zero, as a factored page's tables do.
	var clippingSource: LazyList<StyleAssignment>?
	/// The build's list of the entries holding a box with a padding-box clip: the only ones that can clip; nil reads every entry.
	var clippingCandidates: [Int]?
	/// The target's shared nodes, which entries name by number, and an entry's node list read without decoding the entry.
	var nodePool: NodePool?
	/// Which boxes clip past their borders, found once per page (by sheet, "" for the page) and shared with its layouts.
	let clippingFound = ClippingFound()

	/// An entry's state values, without its nodes: a factored page's come from its combination.
	public func values(of entry: Int) -> [String: NativeValue] {
		entryValues?(entry) ?? assignments[entry].values
	}

	/// The assignment an entry belongs to: itself, or for an interaction state the assignment whose level holds it.
	public func assignmentOf(entry: Int) -> Int {
		groupedAssignment?(entry) ?? interaction.firstIndex { $0.entries.contains(entry) } ?? entry
	}

	/// The plan entry `planSameLayout` names for plan entry `p`: two entries lay out the same when theirs are equal.
	func sameLayout(_ p: Int) -> Int { planSameLayout.indices.contains(p) ? planSameLayout[p] : p }

	/// `entry`'s layout class: what `sameLayout` names for each plan entry it is laid out from (on a factored page, each table's).
	func layoutClass(of entry: Int) -> [Int] {
		if let groupedPlan { return groupedPlan.parts(entry).map(sameLayout) }
		return [sameLayout(entry < planEntries.count ? planEntries[entry] : entry)]
	}

	/// The imgs of `entry` whose height follows their image: the only natural sizes its layout reads.
	public func imageFollowers(_ entry: Int) throws -> [String] {
		guard assignments.indices.contains(entry) else { return [] }
		return try assignments.element(entry).nodes.filter { $0.runtimeImage?.follows == true && $0.frame != nil }.map(\.id).sorted()
	}

	/// `entry` and each assignment that differs from it only in its @media band; an interaction state is laid out only when shown.
	/// Read from the state program: the assignments setting only the band reaches, not every assignment's values (a factored
	/// page has thousands, and this runs on every layout pass).
	/// With `bands`, only the twins in those bands: the ones a page area can select.
	public func bandTwins(of entry: Int, in bands: Set<Int>? = nil) -> Set<Int> {
		guard assignments.indices.contains(entry) else { return [entry] }
		let assignment = entry < next.count ? entry : assignmentOf(entry: entry)
		var twins: Set<Int> = [entry, assignment]
		guard let band = states.firstIndex(where: { $0.key == StyleBands.state }), next.indices.contains(assignment) else { return twins }
		let domain = states[band].domain
		for (column, k) in next[assignment][band].enumerated() where k >= 0 {
			if let bands, !bands.contains(where: { domain[column].strictlyEquals(.number(Double($0))) }) { continue }
			twins.insert(k)
		}
		return twins
	}

	/// Reads the target this host renders, by Dragon target name (`ios`) and the backend it must have been lowered for.
	public static func decode(_ data: Data, target: String = "ios", backend: String = "uikit") throws -> StyleExport {
		let root = try Reader(JSONValue.parse(data), at: "style")
		let fields = try root.object(required: ["schema", "units", "fonts", "targets"], optional: ["compiler", "component", "source", "warnings", "systemFonts", "fontMode", "slots"])
		if fields.has("fontMode") {
			let fontMode = try fields["fontMode"]
			guard ["system", "pinned"].contains(try fontMode.string()) else { throw fontMode.fail("is neither system nor pinned") }
		}
		let schema = try fields["schema"].string()
		guard dragonStyleExportSchemas.contains(schema) else {
			throw PayloadError(path: "style.schema", reason: "unsupported schema \"\(schema)\", this host reads \(dragonStyleExportSchemas)")
		}
		let perState = schema != dragonStyleExportSchemas[0]
		let units = try fields["units"].string()
		guard dragonStyleExportUnits.contains(units) else { throw PayloadError(path: "style.units", reason: "unsupported units \"\(units)\"") }
		// Dragon's reason, for this target, when it leaves the page's scroll range undecided.
		var pageScrollUndecided: String?
		if fields.has("warnings") {
			for warning in try fields["warnings"].array() {
				let w = try warning.object(["code", "message"])
				let message = try w["message"].string()
				if try w["code"].string() == "DRAGON_PAGE_SCROLL_UNDECIDED", message.hasPrefix("\(target): ") {
					pageScrollUndecided = String(message.dropFirst(target.count + 2))
				}
			}
		}
		let chosen = try fields["targets"].field(target)
		if try chosen.keys().contains("groups") {
			guard schema == dragonStyleExportGroupsSchema else { throw chosen.fail("has groups, which only a \(dragonStyleExportGroupsSchema) export has") }
			guard !fields.has("slots") else { throw chosen.fail("a factored page has no slots yet") }
			let t = try chosen.object(
				required: ["backend", "viewport", "dpr", "states", "initial", "assignments", "next", "plan", "groups", "product"],
				optional: ["readiness", "bands", "interaction", "planNames", "planRepeats", "planSameLayout", "anim"])
			let actualBackend = try t["backend"].string()
			guard actualBackend == backend else { throw PayloadError(path: chosen.path + ".backend", reason: "expected backend \(backend), found \(actualBackend)") }
			let viewport = try t["viewport"].object(["width", "height"])
			var style = try grouped(
				t, fonts: try decodeFonts(fields["fonts"]), viewport: (try viewport["width"].number(), try viewport["height"].number()),
				dpr: try t["dpr"].number(), notReady: try readiness(t), pageScrollUndecided: pageScrollUndecided, nodeOf: decodeNode,
				clips: { node in try node.field("writes").array().contains { try $0.field("kind").string() == "padding-box-clip" } })
			if fields.has("systemFonts") { style.systemFaces = try decodeSystemFonts(fields["systemFonts"], target: target) }
			return style
		}
		var style = try decodeTarget(
			chosen, perState: perState, fonts: try decodeFonts(fields["fonts"]), backend: backend, pageScrollUndecided: pageScrollUndecided)
		if fields.has("systemFonts") { style.systemFaces = try decodeSystemFonts(fields["systemFonts"], target: target) }
		if fields.has("slots") { style.slots = try decodeSlots(fields["slots"], plan: style.plan) }
		return style
	}

	/// An export's `slots`: each number Dragon's plan reads, once, with the value it is laid out at.
	private static func decodeSlots(_ reader: Reader, plan: String?) throws -> [StyleSlot] {
		let slots = try reader.array().map { slot in
			let f = try slot.object(required: ["id", "initial"], optional: ["integer"])
			if f.has("integer"), try !f["integer"].bool() { throw PayloadError(path: try f["integer"].path, reason: "integer is only ever true") }
			return StyleSlot(id: try f["id"].string(), initial: try f["initial"].number(), integer: f.has("integer"))
		}
		guard Set(slots.map(\.id)).count == slots.count else { throw PayloadError(path: "style.slots", reason: "a slot is listed twice") }
		guard slots.isEmpty || plan != nil else { throw PayloadError(path: "style.slots", reason: "style values that follow state need Dragon's layout plan, and the export has none") }
		return slots
	}

	/// Reads an app's `markless.native-app-style/0` whose routes are all in it, for one target: each styled route's styles.
	public static func decodeApp(_ data: Data, target: String = "ios", backend: String = "uikit") throws -> [String: StyleExport] {
		let app = try openApp(data, target: target, backend: backend) { file in
			throw PayloadError(path: "style.routes", reason: "the app style names the file \(file), and none was given to read it")
		}
		var routes: [String: StyleExport] = [:]
		for pattern in app.patterns { routes[pattern] = try app.route(pattern) }
		return routes
	}

	/// An app style's index for one target: its write lists and nodes decoded once, and each route's styles decoded when a screen
	/// of the route asks. A route the index names by `file` is read then with `read`, so the phone holds only the pages it opens.
	public static func openApp(
		_ data: Data, target: String = "ios", backend: String = "uikit", read: @escaping (String) throws -> Data
	) throws -> AppStyle {
		let root = try Reader(JSONValue.parse(data), at: "style")
		let fields = try root.object(required: ["version", "units", "warnings", "fonts", "targets"], optional: ["systemFonts"])
		let systemFaces = fields.has("systemFonts") ? try decodeSystemFonts(fields["systemFonts"], target: target) : [:]
		let version = try fields["version"].string()
		guard version == nativeAppStyleVersion else {
			throw PayloadError(path: "style.version", reason: "unsupported version \"\(version)\", this host reads \(nativeAppStyleVersion)")
		}
		let units = try fields["units"].string()
		guard dragonStyleExportUnits.contains(units) else { throw PayloadError(path: "style.units", reason: "unsupported units \"\(units)\"") }
		for warning in try fields["warnings"].array() {
			let w = try warning.object(["pattern", "code", "message"])
			_ = (try w["pattern"].string(), try w["code"].string(), try w["message"].string())
		}
		let fonts = try decodeFonts(fields["fonts"])
		let chosen = try fields["targets"].field(target)
		let targetFields = try chosen.object(required: ["backend", "viewport", "dpr", "writes", "routes"], optional: ["nodes", "planReach"])
		let reach = targetFields.has("planReach") ? try decodePlanReach(targetFields["planReach"]) : nil
		let writes = try targetFields["writes"].array().map { list in _ = try list.array(); return list.value }
		let withWrites = { (node: Reader) throws -> JSONValue in
			guard case let .object(entries) = node.value else { throw node.fail("expected an object") }
			let index = Int(try node.field("writes").number())
			guard writes.indices.contains(index) else { throw node.fail("writes \(index) is not in the target's writes") }
			return .object(entries.map { $0.0 == "writes" ? ("writes", writes[index]) : $0 })
		}
		// Each node of the target's pool decoded the first time an entry names it, then shared by every route.
		let poolNodes = targetFields.has("nodes") ? try targetFields["nodes"].array() : []
		let pool = LazyList(count: poolNodes.count) { (k: Int) throws -> StyleNode in
			try decodeNode(try Reader(try withWrites(poolNodes[k]), at: poolNodes[k].path))
		}
		let listed = { (node: Reader) throws -> StyleNode in
			guard case .number = node.value else { return try decodeNode(try Reader(try withWrites(node), at: node.path)) }
			let index = Int(try node.number())
			guard pool.indices.contains(index) else { throw node.fail("node \(index) is not in the target's nodes") }
			return try pool.element(index)
		}
		// Whether a node clips its children (a padding-box clip write), read from its writes list without decoding the node.
		let clippingWrites = writes.map { list -> Bool in
			guard case let .array(items) = list else { return false }
			return items.contains { item in
				guard case let .object(fields) = item, case let .string(kind)? = fields.first(where: { $0.0 == "kind" })?.1 else { return false }
				return kind == "padding-box-clip"
			}
		}
		let clips = { (node: Reader) throws -> Bool in
			var raw = node
			if case .number = node.value {
				let index = Int(try node.number())
				guard poolNodes.indices.contains(index) else { throw node.fail("node \(index) is not in the target's nodes") }
				raw = poolNodes[index]
			}
			let index = Int(try raw.field("writes").number())
			guard clippingWrites.indices.contains(index) else { throw raw.fail("writes \(index) is not in the target's writes") }
			return clippingWrites[index]
		}
		let raw = { (fields: Fields, key: String) throws -> (String, JSONValue) in (key, try fields[key].value) }
		let expanded = { (reader: Reader, f: Fields, viewport: (String, JSONValue)) throws -> StyleExport in
			let canvassed = { (assignment: Reader) throws in _ = try assignment.object(required: ["values", "nodes", "canvas"], optional: ["bodyBackground"]) }
			try f["assignments"].array().forEach(canvassed)
			var page: [(String, JSONValue)] = [
				try raw(targetFields, "backend"), viewport, try raw(targetFields, "dpr"),
				try raw(f, "readiness"), try raw(f, "states"), try raw(f, "initial"), try raw(f, "assignments"), try raw(f, "next"),
			]
			if f.has("bands") { page.append(("bands", try f["bands"].value)) }
			for key in ["plan", "planNames", "planRepeats", "planSameLayout", "anim"] where f.has(key) { page.append((key, try f[key].value)) }
			var stateBytes: Data?
			if f.has("interaction") {
				let interaction = try f["interaction"].object(required: ["levels"], optional: ["states"])
				if interaction.has("states") {
					stateBytes = try read(try interaction["states"].object(["file", "offsets"])["file"].string())
				} else {
					for level in try interaction["levels"].array() { try level.field("states").array().forEach(canvassed) }
				}
				page.append(try raw(f, "interaction"))
			}
			return try decodeTarget(
				try Reader(.object(page), at: reader.path, keptText: reader.keptText), perState: true, fonts: fonts, backend: backend, nodeOf: listed, stateBytes: stateBytes, read: read,
				pool: pool)
		}
		// A system sheet's content is styled by its own exports, one per resting height, on a factored page as on any other.
		let sheetStyles = { (sheets: Reader) throws -> [SheetStyle] in
			try sheets.array().map { sheet in
				let s = try sheet.object(["node", "heights"])
				let heights = try s["heights"].array().map { height in
					let h = try height.object(
						required: ["snapPoint", "viewport", "readiness", "states", "initial", "next", "assignments"],
						optional: ["bands", "plan", "planNames", "planRepeats", "planSameLayout", "interaction"])
					return (snapPoint: try h["snapPoint"].number(), style: try expanded(height, h, try raw(h, "viewport")))
				}
				guard !heights.isEmpty else { throw sheet.fail("a sheet's styles need at least one resting height") }
				return SheetStyle(node: try s["node"].string(), heights: heights)
			}
		}
		let decodeRoute = { (route: Reader, pattern: String) throws -> StyleExport in
			let f = try route.object(
				required: ["pattern", "component", "compiler", "readiness", "states", "initial", "next", "assignments"],
				optional: ["bands", "sheets", "plan", "planNames", "planRepeats", "planSameLayout", "slots", "anim", "interaction", "groups", "product", "clipping", "faces"])
			guard try f["pattern"].string() == pattern else { throw route.fail("holds the styles of \(try f["pattern"].string()), not \(pattern)") }
			_ = (try f["component"].string(), try f["compiler"].string())
			if f.has("groups") {
				guard !f.has("slots") else { throw route.fail("\(pattern): a factored page has no slots yet") }
				guard try targetFields["backend"].string() == backend else { throw PayloadError(path: chosen.path + ".backend", reason: "expected backend \(backend)") }
				let viewport = try targetFields["viewport"].object(["width", "height"])
				var style = try grouped(
					f, fonts: fonts, viewport: (try viewport["width"].number(), try viewport["height"].number()), dpr: try targetFields["dpr"].number(),
					notReady: try readiness(f), pageScrollUndecided: nil, nodeOf: listed, clips: clips, read: read)
				style.systemFaces = systemFaces
				if f.has("sheets") { style.sheets = try sheetStyles(f["sheets"]) }
				return style
			}
			var style = try expanded(route, f, try raw(targetFields, "viewport"))
			style.systemFaces = systemFaces
			if f.has("clipping") {
				let clipping = try f["clipping"].array().map { Int(try $0.number()) }
				guard clipping.allSatisfy(style.assignments.indices.contains) else { throw route.fail("clipping names an entry the route has not") }
				style.clippingCandidates = clipping
			}
			if f.has("slots") { style.slots = try decodeSlots(f["slots"], plan: style.plan) }
			if f.has("sheets") { style.sheets = try sheetStyles(f["sheets"]) }
			return style
		}
		var entries: [(pattern: String, route: () throws -> Reader)] = []
		for listedAt in try targetFields["routes"].array() {
			let pattern = try listedAt.field("pattern").string()
			guard !entries.contains(where: { $0.pattern == pattern }) else { throw listedAt.fail("route \(pattern) is listed twice") }
			if try listedAt.keys().contains("file") {
				let file = try listedAt.object(["pattern", "file"])["file"].string()
				// An interaction level's tables go to Dragon's runtime as text, so the file's own text is kept rather than parsed and rewritten.
				entries.append((pattern, { try Reader(JSONValue.parse(try read(file), keepingTextOf: "tables", inItemsOf: ["levels", "pool"]), at: file, keptText: true) }))
			} else {
				entries.append((pattern, { listedAt }))
			}
		}
		return AppStyle(patterns: entries.map(\.pattern), reach: reach) { pattern in
			guard let entry = entries.first(where: { $0.pattern == pattern }) else { return nil }
			return try decodeRoute(try entry.route(), pattern)
		}
	}

	private static func decodePlanReach(_ reader: Reader) throws -> PlanReach {
		let f = try reader.object(["densities", "widths", "heights"])
		let range = { (r: Reader) throws -> ClosedRange<Double> in
			let o = try r.object(["min", "max"])
			let (min, max) = (try o["min"].number(), try o["max"].number())
			guard min > 0, min <= max else { throw r.fail("\(min) to \(max) is not a range of sizes") }
			return min...max
		}
		let densities = try f["densities"].array().map { try $0.number() }
		guard !densities.isEmpty, densities.allSatisfy({ $0 > 0 }) else { throw reader.fail("a plan reach needs its ratios") }
		return PlanReach(densities: densities, widths: try range(f["widths"]), heights: try range(f["heights"]))
	}

	/// `systemFonts`: each system face with this target's face; an entry without this target, or a face of an unknown kind, is an error,
	/// except another platform's fallback face (`fallback: true`), which this target's runs never name.
	private static func decodeSystemFonts(_ reader: Reader, target: String) throws -> [String: SystemFace] {
		var out: [String: SystemFace] = [:]
		for entry in try reader.array() {
			let f = try entry.object(required: ["id"], optional: ["fallback", "ios", "android"])
			let id = try f["id"].string()
			guard id.hasPrefix("system:") else { throw entry.fail("\(id) is not a system face id") }
			guard out[id] == nil else { throw entry.fail("\(id) is listed twice") }
			let fallback = f.has("fallback")
			if fallback, try !f["fallback"].bool() { throw entry.fail("\(id): fallback must be true") }
			guard f.has(target) else {
				if fallback { continue }
				throw entry.fail("\(id) has no \(target) face")
			}
			out[id] = try decodeSystemFace(try f[target].object(["face"])["face"])
		}
		return out
	}

	private static func decodeSystemFace(_ face: Reader) throws -> SystemFace {
		switch try face.field("kind").string() {
		case "system":
			let s = try face.object(["kind", "weight", "design"])
			let weight = try s["weight"].number()
			guard weight >= -1, weight <= 1 else { throw face.fail("weight \(weight) is not a UIFont.Weight value") }
			let design = try s["design"].string()
			guard ["default", "serif", "monospaced"].contains(design) else { throw face.fail("unknown system design \"\(design)\"") }
			return .system(weight: weight, design: design)
		case "name":
			let n = try face.object(["kind", "postScriptName"])
			let name = try n["postScriptName"].string()
			guard !name.isEmpty else { throw face.fail("an empty PostScript name") }
			return .named(postScriptName: name)
		case "cascade":
			let c = try face.object(["kind", "base", "text", "postScriptName"])
			let text = try c["text"].string()
			let name = try c["postScriptName"].string()
			guard !text.isEmpty, !name.isEmpty else { throw face.fail("a cascade face needs its text and PostScript name") }
			return .cascade(base: try decodeSystemFace(c["base"]), text: text, postScriptName: name)
		case let kind:
			throw face.fail("unknown system face kind \"\(kind)\"")
		}
	}

	fileprivate static func decodeLines(_ reader: Reader) throws -> [TextLine] {
		try reader.array().map { line in
			let l = try line.object(["top", "baseline", "runs"])
			let runs = try l["runs"].array().map { run in
				let r = try run.object(["face", "size", "glyphs", "xs"])
				let size = try r["size"].number()
				guard size > 0 else { throw run.fail("\(size) is not a positive size") }
				let glyphs = try r["glyphs"].array().map { g -> UInt16 in
					let v = try g.number()
					guard v >= 0, v <= 65535, v == v.rounded() else { throw g.fail("\(v) is not a glyph id") }
					return UInt16(v)
				}
				let xs = try r["xs"].array().map { try $0.number() }
				guard !glyphs.isEmpty else { throw run.fail("a run needs at least one glyph") }
				guard xs.count == glyphs.count else { throw run.fail("a run needs one x per glyph") }
				return GlyphRun(face: try r["face"].string(), size: size, glyphs: glyphs, xs: xs)
			}
			return TextLine(top: try l["top"].number(), baseline: try l["baseline"].number(), runs: runs)
		}
	}

	private static func decodeFonts(_ reader: Reader) throws -> [(id: String, file: String)] {
		try reader.array().map { font in
			let field = try font.object(["id", "file"])
			return (id: try field["id"].string(), file: try field["file"].string())
		}
	}

	private static func decodeTarget(
		_ chosen: Reader, perState: Bool, fonts: [(id: String, file: String)], backend: String, pageScrollUndecided: String? = nil,
		nodeOf: @escaping (Reader) throws -> StyleNode = decodeNode, stateBytes: Data? = nil, read: ((String) throws -> Data)? = nil,
		pool: LazyList<StyleNode> = []
	) throws -> StyleExport {
		let targetFields = try chosen.object(
			required: perState ? ["backend", "viewport", "dpr", "states", "initial", "assignments", "next"] : ["backend", "viewport", "dpr", "nodes"],
			optional: perState ? ["readiness", "bands", "plan", "planNames", "planRepeats", "planSameLayout", "anim", "interaction"] : [])
		let notReady = try readiness(targetFields)
		let actualBackend = try targetFields["backend"].string()
		guard actualBackend == backend else {
			throw PayloadError(path: chosen.path + ".backend", reason: "expected backend \(backend), found \(actualBackend)")
		}
		let viewport = try targetFields["viewport"].object(["width", "height"])
		let checkedNodes = { (reader: Reader) throws -> [StyleNode] in
			let nodes = try reader.array().map(nodeOf)
			var seen = Set<String>()
			for node in nodes {
				guard seen.insert(node.id).inserted else { throw PayloadError(path: reader.path, reason: "duplicate node \(node.id)") }
				if let parent = node.parent, !seen.contains(parent) {
					throw PayloadError(path: reader.path, reason: "\(node.id)'s parent \(parent) is not an earlier node")
				}
			}
			return nodes
		}
		var states: [StyleState] = []
		var initial = 0
		// Each entry's values and paint now; its nodes, most of what the file holds, when the entry is first read.
		var assignments: [(values: [String: NativeValue], nodes: () throws -> [StyleNode], canvas: RGBA?, body: RGBA?)]
		var next: [[[Int]]] = [[]]
		var pageScrolls: [ScrollOffsetRange?] = []
		var interaction: [StyleInteractionLevel] = []
		var planEntries: [Int] = []
		var planEntryCount: Int?
		var laterStates: [Range<Int>] = []
		var entryNodes: [JSONValue] = []
		var laterState: (Reader) throws -> (values: [String: NativeValue], nodes: [StyleNode], canvas: RGBA?, body: RGBA?) = { throw $0.fail("no states file") }
		if perState {
			states = try targetFields["states"].array().map { state in
				let f = try state.object(["key", "domain"])
				return StyleState(key: try f["key"].string(), domain: try f["domain"].array().map { NativeValue(json: $0.value) })
			}
			let decodeAssignment = { (assignment: Reader) throws -> (values: [String: NativeValue], nodes: () throws -> [StyleNode], canvas: RGBA?, body: RGBA?) in
				let f = try assignment.object(required: ["values", "nodes"], optional: ["canvas", "bodyBackground", "pageScroll", "colorScheme"])
				if f.has("colorScheme") {
					let scheme = try f["colorScheme"].string()
					guard scheme == "light" || scheme == "dark" else { throw PayloadError(path: assignment.path + ".colorScheme", reason: "colorScheme is light or dark, not \(scheme)") }
				}
				pageScrolls.append(f.has("pageScroll") ? try decodeRange(try f["pageScroll"]) : nil)
				let valuesReader = try f["values"]
				var values: [String: NativeValue] = [:]
				for key in try valuesReader.keys() { values[key] = NativeValue(json: try valuesReader.field(key).value) }
				guard Set(values.keys) == Set(states.map(\.key)) else { throw PayloadError(path: valuesReader.path, reason: "an assignment's values must name every state") }
				let canvas = f.has("canvas") ? try decodeColor(try f["canvas"]) : nil
				if let canvas, canvas.alpha != 255 { throw PayloadError(path: assignment.path + ".canvas", reason: "the canvas is not opaque") }
				// body's own background, painted in its box over the canvas; null when it is the canvas.
				let bodyReader: Reader? = f.has("bodyBackground") ? try f["bodyBackground"] : nil
				let body = try bodyReader.flatMap { $0.isNull ? nil : try decodeColor($0) }
				if let body, body.alpha != 255 { throw PayloadError(path: assignment.path + ".bodyBackground", reason: "body's background is not opaque") }
				let nodes = try f["nodes"]
				return (values, { try StyleExport.placingRuntimeImages(try checkedNodes(nodes), exported: true) }, canvas, body)
			}
			laterState = { state in
				_ = try state.object(required: ["values", "nodes", "canvas"], optional: ["bodyBackground"])
				let a = try decodeAssignment(state)
				return (a.values, try a.nodes(), a.canvas, a.body)
			}
			assignments = try targetFields["assignments"].array().map { assignment in
				entryNodes.append(try assignment.field("nodes").value)
				return try decodeAssignment(assignment)
			}
			initial = Int(try targetFields["initial"].number())
			next = try targetFields["next"].array().map { row in try row.array().map { column in try column.array().map { Int(try $0.number()) } } }
			let shapeIsRight = next.count == assignments.count && next.allSatisfy { row in
				row.count == states.count && zip(row, states).allSatisfy { column, state in
					column.count == state.domain.count && column.allSatisfy { $0 == -1 || assignments.indices.contains($0) }
				}
			}
			guard shapeIsRight, assignments.indices.contains(initial) else {
				throw PayloadError(path: chosen.path, reason: "the next table and initial do not match the assignments and states")
			}
			// Each assignment's interaction states are entries after the assignments, in level then state order; each names its plan entry.
			planEntries = Array(assignments.indices)
			if targetFields.has("interaction") {
				let reader = try targetFields["interaction"]
				let fields = try reader.object(required: ["levels"], optional: ["states"])
				let levelReaders = try fields["levels"].array()
				guard levelReaders.count == assignments.count else {
					throw PayloadError(path: reader.path, reason: "\(levelReaders.count) interaction levels for \(assignments.count) assignments")
				}
				// States in their own file: each read and decoded when its entry is first read.
				let offsets = fields.has("states") ? try fields["states"].object(["file", "offsets"])["offsets"].array().map { o in
					guard let n = Int(exactly: try o.number()) else { throw o.fail("is not a byte offset") }
					return n
				} : nil
				if offsets != nil, stateBytes == nil { throw reader.fail("the states file was not read") }
				if let offsets, offsets.first != 0 || offsets.last != stateBytes?.count || zip(offsets, offsets.dropFirst()).contains(where: { $0 >= $1 }) {
					throw reader.fail("the states' offsets do not split their file")
				}
				interaction = try levelReaders.map { level in
					let l = try level.object(required: ["tables", "addresses", "states"], optional: ["rows", "planAssignments", "matches"])
					let addresses = try l["addresses"].array().map { try $0.string() }
					var rows: [String: String] = [:]
					if l.has("rows") { let r = try l["rows"]; for key in try r.keys() { rows[key] = try r.field(key).string() } }
					let states = offsets == nil ? try l["states"].array() : []
					let count = offsets == nil ? states.count : Int(try l["states"].number())
					var entries: [Int] = []
					if let offsets {
						for _ in 0..<count {
							guard laterStates.count + 1 < offsets.count else { throw level.fail("more states than the states file holds") }
							entries.append(assignments.count + laterStates.count)
							laterStates.append(offsets[laterStates.count]..<offsets[laterStates.count + 1])
						}
					}
					for state in states {
						entries.append(assignments.count)
						entryNodes.append(try state.field("nodes").value)
						assignments.append(try decodeAssignment(state))
					}
					if l.has("planAssignments") {
						let planned = try l["planAssignments"].array().map { Int(try $0.number()) }
						guard planned.count == entries.count, planned.allSatisfy({ $0 >= levelReaders.count }) else {
							throw level.fail("each state needs a plan entry after the assignments'")
						}
						planEntries += planned
					} else {
						planEntries += entries
					}
					return StyleInteractionLevel(tables: try l["tables"].jsonText(), addresses: addresses, rows: rows, entries: entries)
				}
				if let offsets, laterStates.count != offsets.count - 1 { throw reader.fail("the states file holds states no level names") }
				pageScrolls += Array(repeating: nil, count: laterStates.count)
			}
		} else {
			let nodes = try StyleExport.placingRuntimeImages(try checkedNodes(try targetFields["nodes"]), exported: true)
			assignments = [([:], { nodes }, nil, nil)]
			pageScrolls = [nil]
		}
		let bands = try decodeBands(targetFields, states: states, at: chosen.path)
		let decoded = assignments
		let entryList = LazyList(count: decoded.count + laterStates.count) { k -> (values: [String: NativeValue], nodes: [StyleNode], canvas: RGBA?, body: RGBA?) in
			guard k >= decoded.count else {
				let a = decoded[k]
				return (a.values, try a.nodes(), a.canvas, a.body)
			}
			let state = try Reader(JSONValue.parse(stateBytes!.subdata(in: laterStates[k - decoded.count])), at: "interaction state \(k - decoded.count)")
			guard !(try state.keys().contains("pageScroll")) else { throw state.fail("a state in the states file has a page scroll range") }
			return try laterState(state)
		}
		var style = StyleExport(
			fonts: fonts, viewport: (try viewport["width"].number(), try viewport["height"].number()),
			dpr: try targetFields["dpr"].number(), states: states, initial: initial, assignments: entryList, next: NextTable(next), notReady: notReady,
			bands: bands, pageScrolls: EntryValues(pageScrolls, fill: nil), pageScrollUndecided: pageScrollUndecided)
		style.interaction = LazyList(interaction)
		let inlineValues = decoded.map(\.values)
		style.entryValues = { k in k < inlineValues.count ? inlineValues[k] : entryList[k].values }
		if perState, !pool.isEmpty {
			let inMemory = entryNodes, later = laterStates
			style.nodePool = NodePool(nodes: pool) { k in
				guard k >= inMemory.count else { return inMemory[k] }
				guard case let .object(fields) = try JSONValue.parse(stateBytes!.subdata(in: later[k - inMemory.count])),
					let nodes = fields.first(where: { $0.0 == "nodes" })?.1
				else { throw PayloadError(path: "interaction state \(k - inMemory.count)", reason: "a state needs its nodes") }
				return nodes
			}
		}
		if targetFields.has("plan") {
			let plan = try targetFields["plan"]
			guard try plan.field("version").string() == dragonMarklessPlanVersion else {
				throw PayloadError(path: plan.path + ".version", reason: "this host reads \(dragonMarklessPlanVersion)")
			}
			let file = try plan.keys().contains("file") ? try PlanFile(plan, read: read ?? { _ in throw plan.fail("names a file, and none can be read") }) : nil
			if let file, !file.groups.isEmpty { throw plan.fail("has groups; only a factored page's plan has them") }
			style.plan = file?.text ?? plan.value.jsonText
			style.planScan = file?.scan
			if try file.map({ $0.list != nil }) ?? plan.keys().contains("assignments") {
				let entryCount = try file?.entries.count ?? plan.field("assignments").array().count
				planEntryCount = entryCount
				if let missing = planEntries.first(where: { $0 >= entryCount }) {
					throw PayloadError(path: plan.path + ".assignments", reason: "an assignment lays out as plan entry \(missing), which the plan does not have")
				}
			}
			style.planEntries = planEntries
			let inline = try file?.inline ?? inlineBoxes(ofPlan: plan)
			style.inlineBoxes = LazyList(inline.isEmpty ? [] : planEntries.map { inline[$0] })
		} else {
			// Without a plan every entry is checked now: these are the shapes only Dragon's plan layout lays out.
			let nodes = try decoded.flatMap { try $0.nodes() }
			if let node = nodes.first(where: \.drawsSelectArrow) {
				throw PayloadError(
					path: chosen.path, reason: "\(node.id) draws a drop-down arrow, whose geometry only Dragon's plan layout gives, and the export has no plan")
			}
			if let node = nodes.first(where: \.drawsCheckbox) {
				throw PayloadError(
					path: chosen.path, reason: "\(node.id) draws a themed checkbox, whose marks only Dragon's plan layout gives, and the export has no plan")
			}
		}
		if targetFields.has("planNames") {
			let perEntry = try targetFields["planNames"]
			let names = try decodeNames(perEntry)
			let entries = style.planEntries.isEmpty ? Array(assignments.indices) : style.planEntries
			guard names.count == planEntryCount ?? assignments.count else {
				throw perEntry.fail("names \(names.count) plan entries; the export has \(planEntryCount ?? assignments.count)")
			}
			style.planNames = LazyList(entries.map { names[$0] })
		}
		if targetFields.has("anim") {
			guard style.plan != nil else { throw try targetFields["anim"].fail("animator tables need a layout plan") }
			style.anim = try targetFields["anim"].value.jsonText
		}
		style.planRepeats = try planRepeats(targetFields)
		style.planSameLayout = try decodeSameLayout(targetFields, planEntries: planEntryCount)
		return style
	}

	/// `planSameLayout`: per plan entry, an entry no later than it that lays out as itself.
	private static func decodeSameLayout(_ fields: Fields, planEntries: Int?) throws -> [Int] {
		guard fields.has("planSameLayout") else { return [] }
		let reader = try fields["planSameLayout"]
		let same = try reader.array().map { n -> Int in
			guard let entry = Int(exactly: try n.number()) else { throw n.fail("is not a plan entry") }
			return entry
		}
		guard let planEntries, same.count == planEntries else {
			throw reader.fail("names \(same.count) plan entries; the plan has \(planEntries.map(String.init) ?? "none")")
		}
		for (entry, at) in same.enumerated() where !(0...entry).contains(at) || same[at] != at {
			throw reader.fail("plan entry \(entry) lays out as \(at), which is not an earlier entry that lays out as itself")
		}
		return same
	}

	private static func planRepeats(_ t: Fields) throws -> [PlanRepeat] {
		guard t.has("planRepeats") else { return [] }
		return try t["planRepeats"].array().map { r in
			let f = try r.object(required: ["id", "parent", "template"], optional: ["in"])
			let template = try f["template"].array().map { try $0.string() }
			guard !template.isEmpty else { throw r.fail("a row has at least one box") }
			return PlanRepeat(
				id: try f["id"].string(), parent: try f["parent"].string(), template: template, in: f.has("in") ? try f["in"].string() : nil)
		}
	}

	private static func readiness(_ fields: Fields) throws -> String? {
		guard fields.has("readiness") else { return nil }
		let readiness = try fields["readiness"]
		switch try readiness.field("kind").string() {
		case "ready": _ = try readiness.object(["kind"]); return nil
		case "analysis-only": return try readiness.object(["kind", "reason"])["reason"].string()
		case let kind: throw PayloadError(path: readiness.path + ".kind", reason: "unknown readiness \"\(kind)\"")
		}
	}

	/// Per assignment, each Dragon id the plan names with the export's id for it.
	private static func decodeNames(_ reader: Reader) throws -> [[String: String]] {
		try reader.array().map { assignment in
			var map: [String: String] = [:]
			for pair in try assignment.array() {
				let names = try pair.array()
				guard names.count == 2 else { throw pair.fail("expected a Dragon id and the export's id") }
				map[try names[0].string()] = try names[1].string()
			}
			return map
		}
	}

	private static func decodeBands(_ targetFields: Fields, states: [StyleState], at path: String) throws -> StyleBands? {
		var bands: StyleBands?
		if targetFields.has("bands") {
			let reader = try targetFields["bands"]
			let b = try reader.object(["atoms", "bands", "conditions"])
			let atoms = try b["atoms"].array().map { atom in
				let a = try atom.object(["feature", "comparisons", "keyword"])
				let comparisons = try a["comparisons"].array().map { c in
					let f = try c.object(["op", "value", "num", "den"])
					return (op: try f["op"].string(), value: try f["value"].number(), num: try f["num"].number(), den: try f["den"].number())
				}
				return StyleAtom(feature: try a["feature"].string(), comparisons: comparisons, keyword: try a["keyword"].string())
			}
			let rows = try b["bands"].array().map { row in try row.array().map { try $0.bool() } }
			_ = try b["conditions"].array().map { try $0.string() }
			guard rows.allSatisfy({ $0.count == atoms.count }),
				let state = states.first(where: { $0.key == StyleBands.state }), state.domain.count == rows.count
			else { throw PayloadError(path: reader.path, reason: "the bands do not match the atoms and the \(StyleBands.state) state") }
			bands = StyleBands(atoms: atoms, bands: rows)
		} else if states.contains(where: { $0.key == StyleBands.state }) {
			throw PayloadError(path: path, reason: "\(StyleBands.state) is a state, but there are no bands")
		}
		return bands
	}

	private static func decodeOrder(_ fields: Fields, _ key: String) throws -> [String: [String]] {
		guard fields.has(key) else { return [:] }
		let reader = try fields[key]
		var order: [String: [String]] = [:]
		for parent in try reader.keys() { order[parent] = try reader.field(parent).array().map { try $0.string() } }
		return order
	}

	private static func decodeOpaque(_ fields: Fields, _ key: String) throws -> RGBA? {
		guard fields.has(key) else { return nil }
		let reader = try fields[key]
		if reader.isNull { return nil }
		let color = try decodeColor(reader)
		guard color.alpha == 255 else { throw reader.fail("is not opaque") }
		return color
	}

	/// A factored page (`dragon.native-style-export/2`): the page's table, each group's and their `product`, read as one export
	/// whose entries are the product's combinations and then each combination's interaction states. An entry's nodes are composed
	/// from the table that owns each node (`composedNodes`) when it is first read; it lays out from the page's plan entry with each group's.
	private static func grouped(
		_ t: Fields, fonts: [(id: String, file: String)], viewport: (width: Double, height: Double), dpr: Double, notReady: String?,
		pageScrollUndecided: String?, nodeOf: @escaping (Reader) throws -> StyleNode, clips: (Reader) throws -> Bool,
		read: ((String) throws -> Data)? = nil
	) throws -> StyleExport {
		let at = t.reader.path
		let plan = try t["plan"]
		guard try plan.field("version").string() == dragonMarklessPlanVersion else {
			throw PayloadError(path: plan.path + ".version", reason: "this host reads \(dragonMarklessPlanVersion)")
		}
		let file = try plan.keys().contains("file") ? try PlanFile(plan, read: read ?? { _ in throw plan.fail("names a file, and none can be read") }) : nil
		if file != nil, t.has("anim") { throw try t["anim"].fail("animator tables read the plan as Dragon wrote it, and the plan is in its own file") }
		let groupReaders = try t["groups"].array()
		let tables = [t] + (try groupReaders.map { try $0.object(
			required: ["groupStates", "owned", "assignments"], optional: ["states", "initial", "next", "interaction", "planNames"]) })
		// Each table's entries: an assignment (a group's holds only the nodes it owns) and its children's order. A combination reads
		// every table's values, so those are read now; the rest of an entry when it is first shown (a page shows one entry per table).
		let entryReaders = try tables.map { try $0["assignments"].array() }
		let entryValues = try entryReaders.map { readers in
			try readers.map { entry -> [String: NativeValue] in
				let valuesReader = try entry.field("values")
				var values: [String: NativeValue] = [:]
				for key in try valuesReader.keys() { values[key] = NativeValue(json: try valuesReader.field(key).value) }
				return values
			}
		}
		let entries = entryReaders.enumerated().map { k, readers in
			LazyList(count: readers.count) { e -> (assignment: StyleAssignment, order: [String: [String]]) in
				let entry = readers[e]
				let f = try entry.object(required: ["values", "nodes", "canvas"], optional: ["bodyBackground", "pageScroll", "colorScheme", "order"])
				guard let canvas = try decodeOpaque(f, "canvas") else { throw entry.fail("has no canvas") }
				return ((entryValues[k][e], try f["nodes"].array().map(nodeOf), canvas, try decodeOpaque(f, "bodyBackground")), try decodeOrder(f, "order"))
			}
		}
		// Each table's interaction: per entry its states (indices into the table's pool), their plan entries, and the pool, each state
		// decoded when a touch first shows it.
		var stateNodeReaders: [Reader] = []
		let interactions = try tables.map { table -> (levels: [[Int]], plans: [[Int]], pool: LazyList<SlimState>)? in
			guard table.has("interaction") else { return nil }
			let i = try table["interaction"].object(required: ["levels", "states"], optional: ["matches"])
			let stateReaders = try i["states"].array()
			for state in stateReaders { stateNodeReaders += try state.field("nodes").array() }
			let pool = LazyList(count: stateReaders.count) { k -> SlimState in
				let state = stateReaders[k]
				let s = try state.object(required: ["nodes"], optional: ["removed", "order", "canvas", "bodyBackground", "values", "pageScroll", "colorScheme"])
				return SlimState(
					nodes: try s["nodes"].array().map(nodeOf), removed: s.has("removed") ? Set(try s["removed"].array().map { try $0.string() }) : [],
					order: try decodeOrder(s, "order"), canvas: try decodeOpaque(s, "canvas"), body: try decodeOpaque(s, "bodyBackground"),
					ownBody: s.has("bodyBackground"))
			}
			let levels = try i["levels"].array()
			let states = try levels.map { level in
				try level.field("states").array().map { s in
					let k = Int(try s.number())
					guard pool.indices.contains(k) else { throw s.fail("names state \(k) of \(pool.count)") }
					return k
				}
			}
			let plans = try levels.map { level in
				try level.keys().contains("planAssignments") ? try level.field("planAssignments").array().map { Int(try $0.number()) } : []
			}
			return (states, plans, pool)
		}
		let names = try tables.map { $0.has("planNames") ? try decodeNames($0["planNames"]) : [] }
		var owner: [String: Int] = [:]
		for (k, g) in tables.dropFirst().enumerated() {
			for o in try g["owned"].array() {
				let id = try o.string()
				if id.hasPrefix("node:") { owner[String(id.dropFirst(5))] = k + 1 }
			}
		}
		let groupStates = try tables.dropFirst().map { try $0["groupStates"].array().map { try $0.string() } }
		// The plan: every table's entries; a group's start at its `first`, and it gives the boxes it owns.
		let planGroups: [(first: Int, owned: [String])]
		let planEntries: Range<Int>
		let sentPlan: (@escaping @Sendable (Int) -> [Int], [String: Int]) -> GroupedPlan
		if let file {
			guard file.list != nil else { throw plan.fail("a factored page's plan file has no entry list") }
			planGroups = file.groups
			planEntries = file.entries.indices
			sentPlan = { GroupedPlan(file: file, parts: $0, boxOwner: $1) }
		} else {
			guard case let .object(planFields) = plan.value else { throw plan.fail("expected an object") }
			let entries = try plan.field("assignments").array().map(\.value.jsonText)
			let groups = try plan.field("groups").array()
			planGroups = try groups.map { g in (Int(try g.field("first").number()), try g.field("owned").array().map { try $0.string() }) }
			planEntries = entries.indices
			let owned = try groups.map { g in "\"owned\":\(try g.field("owned").value.jsonText),\"nodes\":\(try g.field("nodes").value.jsonText)" }
			let rest = JSONValue.object(planFields.filter { $0.0 != "assignments" && $0.0 != "groups" }).jsonText
			sentPlan = { GroupedPlan(rest: rest, entries: entries, parts: $0, groups: owned, boxOwner: $1) }
		}
		guard planGroups.count == groupReaders.count else {
			throw plan.fail("the plan has \(planGroups.count) groups; the export has \(groupReaders.count)")
		}
		let firsts = [0] + planGroups.map(\.first)
		var boxOwner: [String: Int] = [:]
		for (k, g) in planGroups.enumerated() { for id in g.owned { boxOwner[id] = k + 1 } }
		// The product: each combination's entry per table, its transitions, and per combination its interaction level.
		// Written by the build as arithmetic (`tables`), or as the stored lists Dragon exports (`assignments`, `next`).
		let product = try t["product"].object(required: ["states", "initial", "rootPaint"], optional: ["interaction", "assignments", "next", "tables"])
		let states = try product["states"].array().map { state in
			let f = try state.object(["key", "domain"])
			return StyleState(key: try f["key"].string(), domain: try f["domain"].array().map { NativeValue(json: $0.value) })
		}
		let tuples: ProductTuples
		let next: NextTable
		if product.has("tables") {
			guard !product.has("assignments"), !product.has("next") else { throw PayloadError(path: at + ".product", reason: "a product written as arithmetic stores no tables") }
			let arithmetic = try ProductArithmetic(try product["tables"], radix: states.map(\.domain.count), tableSizes: entries.map(\.count))
			tuples = ProductTuples(arithmetic)
			next = NextTable(arithmetic)
		} else {
			let rows = try product["assignments"].array().map { try $0.array().map { Int(try $0.number()) } }
			guard rows.allSatisfy({ $0.count == tables.count && $0.enumerated().allSatisfy { entries[$0].indices.contains($1) } }) else {
				throw PayloadError(path: at + ".product.assignments", reason: "a combination names an entry its table does not have")
			}
			let stored = try product["next"].array().map { row in try row.array().map { column in try column.array().map { Int(try $0.number()) } } }
			let shapeIsRight = stored.count == rows.count && stored.allSatisfy { row in
				row.count == states.count && zip(row, states).allSatisfy { column, state in
					column.count == state.domain.count && column.allSatisfy { $0 == -1 || rows.indices.contains($0) }
				}
			}
			guard shapeIsRight else { throw PayloadError(path: at + ".product", reason: "its initial combination or next table names no combination") }
			tuples = ProductTuples(rows)
			next = NextTable(stored)
		}
		let initial = Int(try product["initial"].number())
		guard tuples.indices.contains(initial) else {
			throw PayloadError(path: at + ".product", reason: "its initial combination or next table names no combination")
		}
		let rootPaint = Int(try product["rootPaint"].number())
		guard tables.indices.contains(rootPaint) else { throw PayloadError(path: at + ".product.rootPaint", reason: "names no table") }
		// Each distinct interaction level once (`pool`), and per combination the one it runs (`levels`).
		let productInteraction = product.has("interaction") ? try product["interaction"].object(["levels", "pool"]) : nil
		let pool = try (productInteraction?["pool"].array() ?? []).map { level -> (tables: String, addresses: [String], rows: [String: String], shown: [[Int]]) in
			let l = try level.object(required: ["tables", "addresses", "states"], optional: ["rows", "matches"])
			let shown = try l["states"].array().map { try $0.array().map { Int(try $0.number()) } }
			guard shown.allSatisfy({ $0.count == tables.count }) else { throw level.fail("a state names no state of a table") }
			var rows: [String: String] = [:]
			if l.has("rows") { let r = try l["rows"]; for key in try r.keys() { rows[key] = try r.field(key).string() } }
			return (try l["tables"].jsonText(), try l["addresses"].array().map { try $0.string() }, rows, shown)
		}
		let levelOf = try productInteraction?["levels"].array().map { k -> Int in
			let p = Int(try k.number())
			guard pool.indices.contains(p) else { throw k.fail("names level \(p) of \(pool.count)") }
			return p
		}
		if let levelOf, levelOf.count != tuples.count {
			throw PayloadError(path: at + ".product.interaction", reason: "\(levelOf.count) levels for \(tuples.count) combinations")
		}
		// The entries: every combination, then each combination's interaction states in combination order, found by arithmetic
		// (a page can have millions): `firstState[a]` is combination a's first interaction state.
		var firstState = [tuples.count]
		firstState.reserveCapacity(tuples.count + 1)
		for (a, p) in (levelOf ?? []).enumerated() { firstState.append(firstState[a] + pool[p].shown.count) }
		let entryCount = firstState[firstState.count - 1]
		let starts = firstState
		// A combination's level, made when first read: every combination has one, and a touch reads a few.
		let interaction = LazyList(count: levelOf?.count ?? 0) { a -> StyleInteractionLevel in
			let l = pool[levelOf![a]]
			return StyleInteractionLevel(tables: l.tables, addresses: l.addresses, rows: l.rows, entries: Array(starts[a]..<starts[a + 1]))
		}
		// An entry's combination, and for an interaction state the state each table shows (-1: its entry).
		let entryOf: @Sendable (Int) -> (combination: Int, states: [Int]?) = { entry in
			guard entry >= tuples.count, let levelOf else { return (entry, nil) }
			var low = 0, high = starts.count - 2
			while low < high {
				let mid = (low + high + 1) / 2
				if starts[mid] <= entry { low = mid } else { high = mid - 1 }
			}
			return (low, pool[levelOf[low]].shown[entry - starts[low]])
		}
		let noInteraction = { (k: Int) in PayloadError(path: at, reason: "table \(k) has no interaction states") }
		// What table k shows at entry e and state s (-1: the entry), and its plan entry for that.
		let shownOf = { (k: Int, e: Int, s: Int) throws -> TableShown in
			let (a, order) = try entries[k].element(e)
			let base = TableShown(nodes: a.nodes, order: order, canvas: a.canvas, body: a.body)
			if s < 0 { return base }
			guard let ti = interactions[k], ti.levels.indices.contains(e), ti.levels[e].indices.contains(s) else { throw noInteraction(k) }
			return shownState(base, try ti.pool.element(ti.levels[e][s]))
		}
		let planOf: @Sendable (Int, Int, Int) -> Int = { k, e, s in
			if s < 0 { return firsts[k] + e }
			guard let ti = interactions[k], ti.plans.indices.contains(e), ti.plans[e].indices.contains(s) else { return -1 }
			return ti.plans[e][s]
		}
		let tableCount = tables.count
		let parts: @Sendable (Int) -> [Int] = { entry in
			let (a, states) = entryOf(entry)
			let tuple = tuples[a]
			let st = states ?? Array(repeating: -1, count: tableCount)
			return tuple.indices.map { planOf($0, tuple[$0], st[$0]) }
		}
		// A combination's values, made when asked and not kept: bandTwins reads every combination's.
		let valuesOf: @Sendable (Int) -> [String: NativeValue] = { a in
			var values = entryValues[0][tuples[a][0]]
			for (g, keys) in groupStates.enumerated() {
				let own = entryValues[g + 1][tuples[a][g + 1]]
				for key in keys { if let v = own[key] { values[key] = v } }
			}
			return values
		}
		let assignments = LazyList(count: entryCount) { (entry: Int) throws -> StyleAssignment in
			let (a, st) = entryOf(entry)
			let tuple = tuples[a]
			// The build checked every combination's plan entries where it wrote the file; the host checks the one it reads.
			for (k, p) in parts(entry).enumerated() where !planEntries.indices.contains(p) {
				throw PayloadError(path: at + ".plan", reason: "table \(k)'s entry \(tuple[k]) is laid out from a plan entry the plan does not have")
			}
			let shown = try tuple.indices.map { k in try shownOf(k, tuple[k], st?[k] ?? -1) }
			// Placed as an ungrouped target's nodes are: each runtime image at its write's content box.
			let nodes = try StyleExport.placingRuntimeImages(try composedNodes(shown) { owner[$0] ?? 0 }, exported: true)
			return (valuesOf(a), nodes, shown[rootPaint].canvas, shown[rootPaint].body)
		}
		// A combination's names: the page's entry's, then each group's where it names a box otherwise.
		let planNames = LazyList(count: entryCount) { (entry: Int) -> [String: String] in
			let p = parts(entry)
			var out = names[0].indices.contains(p[0]) ? names[0][p[0]] : [:]
			for g in 1..<p.count where names[g].indices.contains(p[g] - firsts[g]) { out.merge(names[g][p[g] - firsts[g]]) { _, b in b } }
			return out
		}
		let perPlanEntry = try file?.inline ?? inlineBoxes(ofPlan: plan)
		let inline = LazyList(count: entryCount) { (entry: Int) -> Set<String> in
			let p = parts(entry)
			return Set(p.indices.flatMap { k in (perPlanEntry.indices.contains(p[k]) ? perPlanEntry[p[k]] : []).filter { (boxOwner[$0] ?? 0) == k } })
		}
		var style = StyleExport(
			fonts: fonts, viewport: viewport, dpr: dpr, states: states, initial: initial, assignments: assignments, next: next, notReady: notReady,
			bands: try decodeBands(t, states: states, at: at), pageScrolls: EntryValues(count: entryCount, fill: nil),
			pageScrollUndecided: pageScrollUndecided)
		style.interaction = interaction
		let groupedPlan = sentPlan(parts, boxOwner)
		style.plan = file == nil ? plan.value.jsonText : groupedPlan.whole
		style.planScan = file?.scan
		style.groupedPlan = groupedPlan
		style.planRepeats = try planRepeats(t)
		style.planSameLayout = try decodeSameLayout(t, planEntries: planEntries.count)
		style.planNames = planNames
		style.inlineBoxes = inline
		let nodeReaders = try entryReaders.flatMap { try $0.flatMap { try $0.field("nodes").array() } } + stateNodeReaders
		style.groupClippers = try nodeReaders.filter(clips).map(nodeOf)
		style.entryValues = { entry in valuesOf(entryOf(entry).combination) }
		style.groupedAssignment = { entry in entryOf(entry).combination }
		// The animator's tables run over the combinations, each laid out from its tables' entries in the whole plan.
		if t.has("anim") {
			style.anim = try t["anim"].value.jsonText
			style.animCombinations = try product["assignments"].value.jsonText
		}
		return style
	}

	/// Each plan assignment's variant's layout tree, read for the boxes whose kind is `inline`.
	private static func inlineBoxes(ofPlan plan: Reader) throws -> [Set<String>] {
		func collect(_ box: Reader, into ids: inout Set<String>) throws {
			let fields = try box.keys()
			if try box.field("kind").string() == "inline" { ids.insert(try box.field("id").string()) }
			guard fields.contains("children") else { return }
			for child in try box.field("children").array() { try collect(child, into: &ids) }
		}
		guard try plan.keys().contains("variants") else { return [] }
		let variants = try plan.field("variants").array().map { variant in
			var ids = Set<String>()
			try collect(try variant.field("root"), into: &ids)
			return ids
		}
		return try plan.field("assignments").array().map { assignment in
			let index = Int(try assignment.field("variant").number())
			guard variants.indices.contains(index) else { throw assignment.fail("names variant \(index); the plan has \(variants.count)") }
			return variants[index]
		}
	}

	/// This export laid out again by Dragon's plan for a page `width` x `height` points at `scale`, under `titlebar`: every assignment's frames,
	/// border widths, text lines, dashed borders and scroll ranges, in this screen's device pixels. `layout` is Dragon's
	/// translated `runMarklessLayoutWithPlan`, given the plan sent once (`sentPlan`) and a line without it. `slots` holds a value
	/// for each of the export's `slots`, in that order; the colours that follow them are written into each assignment's nodes.
	/// Without a plan the export is returned as it is. An entry whose layout input is the same as one already laid out at these
	/// inputs (`planSameLayout`) takes that entry's answer without calling Dragon; so does each interaction state a touch can show
	/// next, made when first read (`laidAlike`).
	public func laidOut(
		width: Double, height: Double, scale: Double, titlebar: TitlebarArea? = nil, slots values: [Double] = [],
		layout: @escaping (SentPlan, String) -> String,
		rows: ((Int) throws -> [String: [LaidOutRow]])? = nil, rowsLayout: ((SentPlan, String) -> String)? = nil,
		texts: [String: String] = [:], entries: Set<Int>? = nil, previous: StyleExport? = nil,
		naturals: [String: [Double]] = [:]
	) throws -> StyleExport {
		guard let sentPlan else { return self }
		guard values.count == slots.count else {
			throw PayloadError(path: "plan layout", reason: "the export has \(slots.count) slots and the layout was given \(values.count) values")
		}
		let slotted = !slots.isEmpty
		let hex = { (list: [Double]) -> JSONValue in .array(list.map { .string(String($0.bitPattern, radix: 16).leftPadded(16)) }) }
		let slotLine = slotted ? ",\"slots\":\(hex(values).jsonText)" : ""
		var out = self
		var undecided: String?
		var answers = previous?.laidAnswers ?? [:]
		// Released when this returns: an entry made later is made from an answer already given, and must not keep the caller alive.
		let calls = LayoutCalls(layout: { layout(sentPlan, $0) }, rowsLayout: rowsLayout.map { rowsLayout in { rowsLayout(sentPlan, $0) } })
		defer { calls.release() }
		// Entry `k`'s layout line, and its key: the line with each plan entry it sends named by its layout class, so two entries
		// whose layout input is the same have one key.
		func prepared(_ k: Int, sending: Bool = true) throws -> (
			line: String, key: String, live: Bool, names: [String: String], shown: [String: [LaidOutRow]]?, rowEntry: (Int) -> Int,
			relaidTexts: [String: String]
		) {
			let names = k < planNames.count ? planNames[k] : [:]
			let dragonId = Dictionary(names.map { ($1, $0) }, uniquingKeysWith: { a, _ in a })
			// An interaction state's rows are its assignment's; laid out in the state, a row of that assignment takes the state's look
			// (the host shows it on the touched copy only).
			let shown = !planRepeats.isEmpty ? try rows?(assignmentOf(entry: k)) : nil
			let rowEntry = { (a: Int) in a == self.assignmentOf(entry: k) ? k : a }
			// The page's own texts whose current string is not the one this assignment was laid out with, by Dragon id; a text an arm
			// hides there has no box to lay out.
			let nodeText = Dictionary(assignments[k].nodes.compactMap { node in node.frame == nil ? nil : node.text.map { (node.id, $0) } }, uniquingKeysWith: { a, _ in a })
			let changed = texts.filter { id, text in nodeText[id].map { $0 != text } ?? false }.sorted { $0.key < $1.key }
			// The page's texts as this layout lays them out: the changed ones with their current string.
			let relaidTexts = Dictionary(changed.map { ($0.key, $0.value) }, uniquingKeysWith: { a, _ in a })
			let live = shown != nil || !changed.isEmpty
			guard sending else { return ("", "", live, names, shown, rowEntry, relaidTexts) }
			WorkCounts.shared.count(.layoutLines)
			let planEntry = { (a: Int) in self.groupedPlan == nil && a < self.planEntries.count ? self.planEntries[a] : a }
			// A factored page sends each table's entry, then the plan entries its rows are laid out from beyond those.
			var rowParts: [Int] = []
			let rowIndex = { (a: Int, r: PlanRepeat) throws -> Int in
				guard let groupedPlan = self.groupedPlan else { return planEntry(rowEntry(a)) }
				return try groupedPlan.rowEntry(entry: k, combination: self.assignmentOf(entry: k), row: rowEntry(a), template: r.template, rows: &rowParts)
			}
			// `number` names each row's plan entry: on a factored page it is its place among the plan entries sent, in both.
			let lists = { (number: (Int) -> Int) throws -> [JSONValue]? in
				try shown.map { shown in
					try self.planRepeats.flatMap { r -> [JSONValue] in
						// A list an arm hides at this assignment has no box to hold rows: its rows are not laid out there.
						let parentId = names[r.parent] ?? r.parent
						let parentShown = r.parent == "body" || self.assignments[k].nodes.first(where: { $0.id == parentId })?.frame != nil
						// An inner list goes once per row of its outer list, every such row included, even one that shows none of its rows.
						return try self.copies(of: r, shown).map { copy in
							.object([
								("parent", .string(copy.parent)), ("template", .array(r.template.map { .string($0) })),
								("rows", .array(try (parentShown ? shown[copy.rows] ?? [] : []).map { row in
									.object([
										("key", .string(row.key)), ("assignment", .number(Double(number(try rowIndex(row.assignment, r))))),
										("texts", .array(row.texts.sorted { $0.key < $1.key }.map { .array([.string(dragonId[$0.key] ?? $0.key), .string($0.value)]) })),
									] + (slotted ? [("slots", hex(zip(self.slots, values).map { row.slots[$0.id] ?? $1 }))] : []))
								})),
							])
						}
					}
				}
			}
			let sentLists = try lists { $0 }
			let keyLists = groupedPlan == nil ? try lists(sameLayout) : sentLists
			// Dragon keeps the plan it was sent once; a factored page's line names the plan entries this layout reads, in order, and
			// its key names them by their layout classes.
			let sentEntries = groupedPlan.map { $0.entries(ofEntry: k, rows: rowParts) }
			let planFields = groupedPlan.map { g in "\(g.line),\"entries\":[\((sentEntries ?? []).map(String.init).joined(separator: ","))]" } ?? ""
			let keyFields = sentEntries.map { ",\"classes\":[\($0.map { String(sameLayout($0)) }.joined(separator: ","))]" } ?? ""
			let size = ",\"dpr\":\(JSONValue.number(scale).jsonText),\"viewport\":{\"width\":\(JSONValue.number(width).jsonText),\"height\":\(JSONValue.number(height).jsonText)},\"safeArea\":{\"top\":0,\"right\":0,\"bottom\":0,\"left\":0}"
				+ (titlebar.map { ",\"titlebarArea\":\($0.jsonText)" } ?? "")
			var line = "{\"assignment\":\(groupedPlan == nil ? planEntry(k) : 0)\(size)\(planFields)\(slotLine)"
			var key = "{\"assignment\":\(groupedPlan == nil ? sameLayout(planEntry(k)) : 0)\(size)\(keyFields)\(slotLine)"
			if let sentLists { line += ",\"rows\":\(JSONValue.array(sentLists).jsonText)" }
			if let keyLists { key += ",\"rows\":\(JSONValue.array(keyLists).jsonText)" }
			var tail = ""
			if !changed.isEmpty {
				if shown == nil { tail += ",\"rows\":[]" }
				tail += ",\"texts\":" + JSONValue.array(changed.map { .array([.string(dragonId[$0.key] ?? $0.key), .string($0.value)]) }).jsonText
			}
			// Each img of this assignment whose height follows its image, by Dragon id: its decoded natural size in CSS px, or null while
			// it has none (laid out 0 by 0).
			let followers = try imageFollowers(k)
			if !followers.isEmpty {
				tail += ",\"naturals\":" + JSONValue.object(followers.sorted().map { id in
					(dragonId[id] ?? id, naturals[id].map { JSONValue.array($0.map { .number($0) }) } ?? .null)
				}).jsonText
			}
			tail += ",\"sticky\":true,\"textAreas\":true}"
			return (line + tail, key + tail, live, names, shown, rowEntry, relaidTexts)
		}
		// Each entry's key as `lay` built it.
		var keys: [Int: String] = [:]
		// A state that lays out as its assignment (`laidAlike`) takes that answer as given: building its line would only rebuild the key.
		func lay(_ k: Int, answered: LaidAnswer? = nil) throws -> (assignment: StyleAssignment, page: ScrollOffsetRange?, sticky: [StickyRow]) {
			let (line, key, live, names, shown, rowEntry, relaidTexts) = try prepared(k, sending: answered == nil)
			if answered == nil { keys[k] = key }
			let known = answered ?? answers[key]
			let answer: String
			if let known {
				answer = known.text
			} else {
				guard !live || calls.hasRowsLayout else { throw PayloadError(path: "plan layout", reason: "a page whose texts follow state needs Dragon's live layout") }
				guard shown == nil || calls.hasRowsLayout else { throw PayloadError(path: "plan layout", reason: "a page with rows needs Dragon's rows layout") }
				answer = try calls.run(line, live: live)
			}
			let result = try Reader(JSONValue.parse(Data(answer.utf8)), at: "plan layout")
			let parts = try result.array()
			// Dragon's live layout answers a slotted page with each row's write numbers, an empty list when it lays out texts and no rows.
			let fixed = !slotted ? 3 : (live ? 5 : 4)
			guard parts.count >= fixed, parts.count <= fixed + 4, try parts[0].string() == "ok" else {
				throw PayloadError(path: "plan layout", reason: "Dragon's layout at \(width) x \(height) points and \(scale)x failed: \(result.value.jsonText)")
			}
			// A row's copy is named "<Dragon id>@<key>": the export names it by the template's export id and the key.
			let exportId = { (id: String) -> String in
				guard let at = id.firstIndex(of: "@") else { return names[id] ?? id }
				let base = String(id[..<at])
				return "\(names[base] ?? base)\(id[at...])"
			}
			var arrows: [String: (strokeWidth: Double, points: [Double])] = [:]
			var marks: [String: CheckboxMarks] = [:]
			var sticky: [StickyRow] = []
			var areas: [String: TextAreaLines] = [:]
			var tags: Set<String> = []
			for tagged in parts[fixed...] {
				let suffix = try tagged.array()
				guard suffix.count == 2 else { throw tagged.fail("expected [tag, entries]") }
				let tag = try suffix[0].string()
				guard tags.insert(tag).inserted else { throw tagged.fail("\(tag) is given twice") }
				if tag == "sticky" {
					for entry in try suffix[1].array() {
						let s = try entry.array()
						guard s.count == 15 else { throw entry.fail("expected an id and 14 numbers") }
						sticky.append(StickyRow(id: exportId(try s[0].string()), row: entry.value))
					}
					continue
				}
				if tag == "text-areas" {
					for entry in try suffix[1].array() {
						let t = try entry.array()
						guard t.count == 4 else { throw entry.fail("expected id, pitch, above and insets") }
						let insets = try t[3].array().map { try planNumber($0.value) }
						guard insets.count == 4 else { throw t[3].fail("insets are top, right, bottom and left") }
						areas[exportId(try t[0].string())] = TextAreaLines(pitch: try planNumber(t[1].value), above: try planNumber(t[2].value), insets: insets)
					}
					continue
				}
				if tag == "checkbox-marks" {
					for entry in try suffix[1].array() {
						let m = try entry.array()
						guard m.count == 11 else { throw entry.fail("expected id, square, plain, radius, insets, border width, check and check width") }
						let id = exportId(try m[0].string())
						guard marks[id] == nil else { throw entry.fail("\(id) has two checkbox marks") }
						let n = { (k: Int) throws -> Double in try planNumber(m[k].value) }
						let check = try m[9].array().map { try planNumber($0.value) }
						guard check.count == 6 else { throw m[9].fail("a check is three points") }
						marks[id] = CheckboxMarks(
							originX: 0, originY: 0, x: try n(1), y: try n(2), side: try n(3), plain: try m[4].bool(), radius: try n(5),
							backgroundInset: try n(6), borderInset: try n(7), borderWidth: try n(8), check: check, checkWidth: try n(10))
					}
					continue
				}
				guard tag == "menulist-arrows" else { throw tagged.fail("unknown tag \(tag)") }
				for arrow in try suffix[1].array() {
					let a = try arrow.array()
					guard a.count == 3 else { throw arrow.fail("expected id, stroke width and path") }
					let id = exportId(try a[0].string())
					guard arrows[id] == nil else { throw arrow.fail("\(id) has two arrows") }
					var points: [Double] = []
					for (k, segment) in try a[2].array().enumerated() {
						let g = try segment.array()
						guard g.count == 3, try g[0].string() == (k == 0 ? "move" : "line") else {
							throw segment.fail("an arrow's path is a move and then lines")
						}
						points += [try planNumber(g[1].value), try planNumber(g[2].value)]
					}
					guard points.count >= 4 else { throw arrow.fail("an arrow's path needs a move and a line") }
					arrows[id] = (try planNumber(a[1].value), points)
				}
			}
			let bits = { (reader: Reader) throws -> JSONValue in try planNumbers(reader.value) }
			let page = try parts[1].array()
			// Dragon's ["undecided", node, reason] when it could not decide the page's range at this size.
			if page.count == 3 { undecided = "\(try page[1].string()): \(try page[2].string())" }
			let pageRange = page.count == 3 ? nil : try StyleExport.decodeRange(Reader(.object(zip(["minX", "maxX", "minY", "maxY"], try page.map { try bits($0) }).map { ($0, $1) }), at: parts[1].path))
			var geometry: [String: Reader] = [:]
			for node in try parts[2].array() { geometry[exportId(try node.array()[0].string())] = node }
			var slotWrites: [String: [(kind: String, path: Reader, value: Double)]] = [:]
			if slotted {
				for write in try parts[3].array() {
					let w = try write.array()
					guard w.count == 4 else { throw write.fail("expected node, write kind, path and value") }
					slotWrites[try w[0].string(), default: []].append((try w[1].string(), w[2], try planNumber(w[3].value)))
				}
			}
			// Each row's own write numbers, by row key and the template node they write: the row's copy takes them.
			var rowWrites: [String: [String: [(kind: String, path: Reader, value: Double)]]] = [:]
			if slotted, shown != nil {
				for entry in try parts[4].array() {
					let e = try entry.array()
					guard e.count == 2 else { throw entry.fail("expected a row key and its writes") }
					var own: [String: [(kind: String, path: Reader, value: Double)]] = [:]
					for write in try e[1].array() {
						let w = try write.array()
						guard w.count == 4 else { throw write.fail("expected node, write kind, path and value") }
						own[try w[0].string(), default: []].append((try w[1].string(), w[2], try planNumber(w[3].value)))
					}
					rowWrites[try e[0].string()] = own
				}
			}
			let assignment = assignments[k]
			// The template of each list: one row's nodes, which no view shows; each row is a copy of them laid out here.
			var template: [String: (list: PlanRepeat, top: Bool)] = [:]
			if shown != nil {
				let parentOf = Dictionary(assignment.nodes.map { ($0.id, $0.parent) }, uniquingKeysWith: { first, _ in first })
				for r in planRepeats {
					let tops = Set(r.template.map { names[$0] ?? $0 })
					for node in assignment.nodes {
						var at: String? = node.id
						while let id = at, !tops.contains(id) { at = parentOf[id] ?? nil }
						if at != nil { template[node.id] = (r, tops.contains(node.id)) }
					}
				}
			}
			// Each row's assignment's nodes by id, read once per assignment rather than searched per node.
			var rowNodes: [Int: [String: StyleNode]] = [:]
			let rowNode = { (a: Int, id: String) -> StyleNode? in
				if let known = rowNodes[a] { return known[id] }
				let byId = Dictionary(self.assignments[a].nodes.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
				rowNodes[a] = byId
				return byId[id]
			}
			var withRows: [StyleNode] = []
			for node in assignment.nodes {
				guard let (list, top) = template[node.id], let shown else {
					withRows.append(node)
					continue
				}
				withRows.append(node.hidden())
				for copy in copies(of: list, shown) {
					for row in shown[copy.rows] ?? [] {
						guard let own = rowNode(rowEntry(row.assignment), node.id) else {
							throw PayloadError(path: "plan layout", reason: "assignment \(row.assignment) has no node \(node.id) for row \(row.key)")
						}
						let key = "\(copy.prefix)\(row.key)"
						// A top box of an inner list's row hangs from its list's parent box as copied in the outer row.
						let outerKey = copy.prefix.isEmpty ? nil : String(copy.prefix.dropLast())
						let laid = StyleNode(
							id: "\(node.id)@\(key)", parent: top ? node.parent.map { p in outerKey.map { "\(p)@\($0)" } ?? p } : node.parent.map { "\($0)@\(key)" },
							isText: own.isText, isAnonymous: own.isAnonymous, text: own.isText ? (row.texts[node.id] ?? own.text) : own.text,
							frame: own.frame, borderWidths: own.borderWidths, writes: own.writes, borderOps: own.borderOps, scrollRange: own.scrollRange,
							lines: own.lines)
						// A row's text its item empties has no box, as on the web.
						if laid.isText, laid.text == "" {
							withRows.append(laid.hidden())
							continue
						}
						withRows.append(try (rowWrites[key]?[node.id] ?? []).reduce(laid) { try StyleExport.patched($0, kind: $1.kind, path: $1.path, value: $1.value) })
					}
				}
			}
			if let missing = slotWrites.keys.first(where: { id in !assignment.nodes.contains { $0.id == id } }) {
				throw PayloadError(path: "plan layout", reason: "Dragon's layout writes a slot into \(missing), which assignment \(k) does not have")
			}
			var nodes = try withRows.map { node in
				try (slotWrites[node.id] ?? []).reduce(node) { try StyleExport.patched($0, kind: $1.kind, path: $1.path, value: $1.value) }
			}.map { node -> StyleNode in
				guard node.frame != nil else { return node }
				guard let g = geometry[node.id] else {
					// A text whose state emptied it has no box, as on the web.
					if node.isText, relaidTexts[node.id] == "" { return node.hidden() }
					throw PayloadError(path: "plan layout", reason: "Dragon's layout has no box for \(node.id)")
				}
				let f = try g.array()
				guard f.count == 6 else { throw g.fail("expected id, frame, border widths, lines, border operations and scroll range") }
				let frame = try f[1].array().map { try planNumber($0.value) }
				guard frame.count == 4 else { throw f[1].fail("expected x, y, width and height") }
				let widths = f[2].isNull ? nil : try f[2].array().map { try planNumber($0.value) }
				let lines = f[3].isNull ? nil : try StyleExport.decodeLines(Reader(.array(try f[3].array().map { line in
					let l = try line.array()
					return .object([("top", try bits(l[0])), ("baseline", try bits(l[1])), ("runs", .array(try l[2].array().map { run in
						let r = try run.array()
						return .object([("face", r[0].value), ("size", try bits(r[1])), ("glyphs", try bits(r[2])), ("xs", try bits(r[3]))])
					}))])
				}), at: f[3].path))
				let ops = f[4].isNull ? nil : try StyleExport.decodeBorderOps(Reader(try planBorderOps(f[4]), at: f[4].path))
				let range = f[5].isNull ? nil : try StyleExport.decodeRange(Reader(.object(zip(["minX", "maxX", "minY", "maxY"], try f[5].array().map { try bits($0) }).map { ($0, $1) }), at: f[5].path))
				return StyleNode(
					id: node.id, parent: node.parent, isText: node.isText, isAnonymous: node.isAnonymous,
					text: node.isText ? (relaidTexts[node.id] ?? node.text) : node.text,
					frame: Frame(x: frame[0], y: frame[1], width: frame[2], height: frame[3]),
					borderWidths: widths.map { ($0[0], $0[1], $0[2], $0[3]) }, writes: node.writes, borderOps: ops,
					scrollRange: range, lines: node.isText ? lines : nil)
			}
			var absolute: [String: (x: Double, y: Double)] = [:]
			for (index, node) in nodes.enumerated() {
				guard let frame = node.frame else { continue }
				var parent = (x: 0.0, y: 0.0)
				if let id = node.parent {
					guard let at = absolute[id] else { continue }
					parent = at
				}
				let at = (x: parent.x + frame.x, y: parent.y + frame.y)
				absolute[node.id] = at
				if let arrow = arrows.removeValue(forKey: node.id) {
					guard node.drawsSelectArrow else { throw PayloadError(path: "plan layout", reason: "Dragon's layout gives \(node.id) an arrow, but it draws none") }
					// Dragon snaps each edge from its absolute device px position, halves upward (Blink LayoutUnit::Round).
					nodes[index].selectArrow = SelectArrow(
						originX: (at.x + 0.5).rounded(.down) - at.x, originY: (at.y + 0.5).rounded(.down) - at.y,
						strokeWidth: arrow.strokeWidth, points: arrow.points)
				} else if node.drawsSelectArrow {
					throw PayloadError(path: "plan layout", reason: "\(node.id) draws a drop-down arrow, but Dragon's layout gives it no arrow geometry")
				}
				if let lines = areas.removeValue(forKey: node.id) { nodes[index].textAreaLines = lines }
				if let m = marks.removeValue(forKey: node.id) {
					guard node.drawsCheckbox else { throw PayloadError(path: "plan layout", reason: "Dragon's layout gives \(node.id) checkbox marks, but it draws no checkbox") }
					nodes[index].checkboxMarks = CheckboxMarks(
						originX: (at.x + 0.5).rounded(.down) - at.x, originY: (at.y + 0.5).rounded(.down) - at.y, x: m.x, y: m.y, side: m.side,
						plain: m.plain, radius: m.radius, backgroundInset: m.backgroundInset, borderInset: m.borderInset, borderWidth: m.borderWidth,
						check: m.check, checkWidth: m.checkWidth)
				} else if node.drawsCheckbox {
					throw PayloadError(path: "plan layout", reason: "\(node.id) draws a themed checkbox, but Dragon's layout gives it no marks")
				}
			}
			if let stray = arrows.keys.sorted().first {
				throw PayloadError(path: "plan layout", reason: "Dragon's layout gives an arrow for \(stray), which it shows no box for")
			}
			if let stray = marks.keys.sorted().first {
				throw PayloadError(path: "plan layout", reason: "Dragon's layout gives checkbox marks for \(stray), which it shows no box for")
			}
			let padding = StyleExport.runtimeImagePadding(assignment.nodes, dpr: dpr)
			nodes = try StyleExport.placingRuntimeImages(nodes, exported: false) { id in
				padding[id.firstIndex(of: "@").map { String(id[..<$0]) } ?? id].map { $0.map { $0 * scale } }
			}
			if known == nil { answers[key] = LaidAnswer(text: answer, page: pageRange, sticky: sticky) }
			return ((assignment.values, nodes, assignment.canvas, assignment.body), pageRange, sticky)
		}
		// An entry the page does not show yet keeps the boxes it had; the host lays it out when a state first shows it.
		let kept = previous ?? self
		guard groupedPlan == nil || entries != nil else { throw PayloadError(path: "plan layout", reason: "a factored page lays out only the entries it shows") }
		var done: [Int: (assignment: StyleAssignment, page: ScrollOffsetRange?, sticky: [StickyRow])] = [:]
		for k in entries?.sorted() ?? Array(assignments.indices) { done[k] = try lay(k) }
		// The entries a touch can show next: each laid assignment's interaction states. One whose key was answered is made from that
		// answer when first read, so the touch lays nothing out. (A state change's assignment is laid out when it is reached, from
		// the answer its key has if any: the assignments one change reaches are too many to key at every layout.)
		// A state has its assignment's key when it has the same layout class (so the same tree, texts and boxes) and each of its
		// rows is laid out from a plan entry of the same class at the same place in the line; read without building the line.
		/// An assignment's shown rows, each with the plan entry it is laid out from, and the assignment's classes with them.
		struct RowsLaid {
			let rows: [(row: LaidOutRow, at: GroupedPlan.RowAt)]
			let entries: [Int]
			let classes: [Int]
		}
		// Read once per assignment for all its states (about 200 on a factored page), not once per state; nil when unreadable.
		var rowsLaid: [Int: RowsLaid?] = [:]
		func rowsLaidOf(_ a: Int, _ groupedPlan: GroupedPlan, _ rows: (Int) throws -> [String: [LaidOutRow]]) -> RowsLaid? {
			if let known = rowsLaid[a] { return known }
			let made: RowsLaid? = {
				guard let shown = try? rows(a) else { return nil }
				let names = a < planNames.count ? planNames[a] : [:]
				let sent = groupedPlan.parts(a)
				var listed: [(row: LaidOutRow, at: GroupedPlan.RowAt)] = [], entries: [Int] = [], aRows: [Int] = []
				for r in planRepeats {
					let parentId = names[r.parent] ?? r.parent
					guard r.parent == "body" || assignments[a].nodes.first(where: { $0.id == parentId })?.frame != nil else { continue }
					for row in copies(of: r, shown).flatMap({ shown[$0.rows] ?? [] }) {
						guard let at = try? groupedPlan.rowAt(combination: a, row: row.assignment, template: r.template) else { return nil }
						listed.append((row, at))
						entries.append(groupedPlan.rowEntry(entry: a, row: row.assignment, at: at, sent: sent, rows: &aRows))
					}
				}
				return RowsLaid(rows: listed, entries: entries, classes: (sent + aRows).map(sameLayout))
			}()
			rowsLaid[a] = .some(made)
			return made
		}
		func keyedAs(_ c: Int, _ a: Int) -> Bool {
			guard layoutClass(of: c) == layoutClass(of: a) else { return false }
			// An ungrouped page names each row's plan entry, which for a row of `a` is `c`'s, of the same class.
			guard let groupedPlan, !planRepeats.isEmpty, let rows else { return true }
			guard let laid = rowsLaidOf(a, groupedPlan, rows) else { return false }
			let sent = groupedPlan.parts(c)
			var cRows: [Int] = []
			for (i, laidRow) in laid.rows.enumerated() {
				let row = laidRow.row.assignment == a ? c : laidRow.row.assignment
				guard groupedPlan.rowEntry(entry: c, row: row, at: laidRow.at, sent: sent, rows: &cRows) == laid.entries[i] else { return false }
			}
			return (sent + cRows).map(sameLayout) == laid.classes
		}
		let earlier = previous?.laidAlike ?? []
		var alike: [Int: LaidAnswer] = [:]
		for a in done.keys.sorted() where a < next.count && interaction.indices.contains(a) {
			guard let key = keys[a], let answer = answers[key] else { continue }
			for c in interaction[a].entries where done[c] == nil && !earlier.contains(c) && keyedAs(c, a) { alike[c] = answer }
		}
		let laid = done.mapValues(\.assignment)
		let made = Set(alike.keys)
		let before = kept.assignments
		out.assignments = LazyList(count: assignments.count) { k in try laid[k] ?? (alike[k].map { try lay(k, answered: $0).assignment } ?? before.element(k)) }
		out.clippingSource = clippingSource ?? assignments
		if groupedPlan != nil {
			var pages = kept.pageScrolls
			var stickies = kept.pageSticky.count == 0 ? EntryValues(count: assignments.count, fill: []) : kept.pageSticky
			for (k, laid) in done {
				pages[k] = laid.page
				stickies[k] = laid.sticky
			}
			for (k, answer) in alike {
				pages[k] = answer.page
				stickies[k] = answer.sticky
			}
			out.pageScrolls = pages
			out.pageSticky = stickies
		} else {
			var pages: [ScrollOffsetRange?] = []
			var stickies: [[StickyRow]] = []
			for k in assignments.indices {
				let fresh = done[k].map { ($0.page, $0.sticky) } ?? alike[k].map { ($0.page, $0.sticky) }
				pages.append(fresh.map { $0.0 } ?? (k < kept.pageScrolls.count ? kept.pageScrolls[k] : nil))
				stickies.append(fresh.map { $0.1 } ?? (k < kept.pageSticky.count ? kept.pageSticky[k] : []))
			}
			out.pageScrolls = EntryValues(pages, fill: nil)
			out.pageSticky = EntryValues(stickies, fill: [])
		}
		out.laidAnswers = answers
		out.laidAlike = earlier.union(made)
		if let undecided { out.pageScrollUndecided = undecided }
		out.viewport = (width, height)
		out.dpr = scale
		return out
	}

	/// Each runtime image's padding at the export's layout, in CSS px (top, right, bottom, left): its content box less its frame and
	/// borders. A phone lays the page out at its own size and keeps these, as px padding does not follow the layout.
	static func runtimeImagePadding(_ nodes: [StyleNode], dpr: Double) -> [String: [Double]] {
		var out: [String: [Double]] = [:]
		_ = try? placingRuntimeImages(nodes, exported: true) { _ in nil }.forEach { node in
			guard let place = node.runtimeImagePlace, let frame = node.frame else { return }
			let w = node.borderWidths ?? (0, 0, 0, 0)
			let left = place.content.x - place.originX - w.left, top = place.content.y - place.originY - w.top
			let right = frame.width - w.left - w.right - left - place.content.width
			let bottom = frame.height - w.top - w.bottom - top - place.content.height
			out[node.id] = [top, right, bottom, left].map { $0 / dpr }
		}
		return out
	}

	/// `nodes` with each framed runtime image placed: at the export's layout, its write's content box; at a phone's, its frame
	/// less its borders and the export's `padding` for it (device px, top, right, bottom, left).
	static func placingRuntimeImages(
		_ nodes: [StyleNode], exported: Bool, padding: (String) -> [Double]? = { _ in nil }
	) throws -> [StyleNode] {
		var absolute: [String: (x: Double, y: Double)] = [:]
		var out = nodes
		for (index, node) in nodes.enumerated() {
			guard let frame = node.frame else { continue }
			var parent = (x: 0.0, y: 0.0)
			if let id = node.parent {
				guard let at = absolute[id] else { continue }
				parent = at
			}
			let at = (x: parent.x + frame.x, y: parent.y + frame.y)
			absolute[node.id] = at
			guard let image = node.runtimeImage else { continue }
			let content: Frame
			if exported {
				guard let lu = image.content else { throw PayloadError(path: "style", reason: "\(node.id) draws an image its app loads, but the export gives it no content box") }
				let u = dragonLayoutUnitsPerPx
				content = Frame(x: lu.x / u, y: lu.y / u, width: lu.width / u, height: lu.height / u)
			} else {
				guard let p = padding(node.id) else { throw PayloadError(path: "plan layout", reason: "\(node.id) draws an image its app loads, but the export has no content box for it") }
				let w = node.borderWidths ?? (0, 0, 0, 0)
				let left = w.left + p[3], top = w.top + p[0]
				content = Frame(
					x: at.x + left, y: at.y + top, width: max(0, frame.width - left - w.right - p[1]), height: max(0, frame.height - top - w.bottom - p[2]))
			}
			out[index].runtimeImagePlace = RuntimeImagePlace(content: content, originX: at.x, originY: at.y)
		}
		return out
	}

	/// The node with one number of its `kind` write replaced: a colour channel the app computes, as Dragon's layout gives it.
	private static func patched(_ node: StyleNode, kind: String, path: Reader, value: Double) throws -> StyleNode {
		let steps = try path.array()
		let refused = PayloadError(path: "plan layout", reason: "Dragon's layout writes a slot into \(node.id)'s \(kind) at \(path.value.jsonText), which this host does not apply")
		func channel(_ color: RGBA, _ step: Reader) throws -> RGBA {
			guard step.isString else { throw refused }
			switch try step.string() {
			case "r": return RGBA(r: value, g: color.g, b: color.b, alpha: color.alpha)
			case "g": return RGBA(r: color.r, g: value, b: color.b, alpha: color.alpha)
			case "b": return RGBA(r: color.r, g: color.g, b: value, alpha: color.alpha)
			case "alpha": return RGBA(r: color.r, g: color.g, b: color.b, alpha: value)
			default: throw refused
			}
		}
		func named(_ step: Reader, _ name: String) -> Bool { step.isString && (try? step.string()) == name }
		var found = false
		let writes = try node.writes.map { write -> StyleWrite in
			switch (kind, write) {
			case let ("background-color", .backgroundColor(color)):
				guard steps.count == 2, named(steps[0], "color") else { throw refused }
				found = true
				return .backgroundColor(try channel(color, steps[1]))
			case let ("text-color", .textColor(color)):
				guard steps.count == 2, named(steps[0], "color") else { throw refused }
				found = true
				return .textColor(try channel(color, steps[1]))
			case let ("border-colors", .borderColors(colors)):
				guard steps.count == 3, named(steps[0], "colors"), case let .number(side) = steps[1].value, let index = colors.indices.first(where: { Double($0) == side }) else {
					throw refused
				}
				found = true
				var moved = colors
				moved[index] = try channel(colors[index], steps[2])
				return .borderColors(moved)
			default: return write
			}
		}
		guard found else { throw refused }
		return StyleNode(
			id: node.id, parent: node.parent, isText: node.isText, isAnonymous: node.isAnonymous, text: node.text, frame: node.frame,
			borderWidths: node.borderWidths, writes: writes, borderOps: node.borderOps, scrollRange: node.scrollRange, lines: node.lines)
	}

	/// A scroll range, or nil for JSON null.
	fileprivate static func decodeRange(_ reader: Reader) throws -> ScrollOffsetRange? {
		if reader.isNull { return nil }
		let r = try reader.object(["minX", "maxX", "minY", "maxY"])
		return ScrollOffsetRange(minX: try r["minX"].number(), maxX: try r["maxX"].number(), minY: try r["minY"].number(), maxY: try r["maxY"].number())
	}

	private static func decodeNode(_ node: Reader) throws -> StyleNode {
		let field = try node.object(required: ["id", "parent", "kind", "native", "text", "frame", "borderWidths", "writes"], optional: ["borderOps", "scrollRange", "lines"])
		let kind = try field["kind"].string()
		let native = try field["native"].string()
		var isText = false
		var isAnonymous = false
		switch (kind, native) {
		case ("element", "DragonBoxView"): break
		case ("text", "DragonTextView"): isText = true
		case ("anonymous", _): isAnonymous = true
		default: throw PayloadError(path: node.path, reason: "unknown node kind \(kind) with native view \(native)")
		}
		let frameReader = try field["frame"]
		let frame: Frame? = try frameReader.isNull ? nil : {
			let f = try frameReader.object(["x", "y", "width", "height"])
			return Frame(x: try f["x"].number(), y: try f["y"].number(), width: try f["width"].number(), height: try f["height"].number())
		}()
		let widthsReader = try field["borderWidths"]
		let borderWidths: (Double, Double, Double, Double)? = try widthsReader.isNull ? nil : {
			let w = try widthsReader.object(["top", "right", "bottom", "left"])
			return (try w["top"].number(), try w["right"].number(), try w["bottom"].number(), try w["left"].number())
		}()
		let textReader = try field["text"]
		let lines = field.has("lines") ? try decodeLines(try field["lines"]) : nil
		if lines != nil, !isText || frame == nil || textReader.isNull { throw node.fail("only a framed text node with a text has lines") }
		return StyleNode(
			id: try field["id"].string(), parent: try field["parent"].optionalString(), isText: isText, isAnonymous: isAnonymous,
			text: textReader.isNull ? nil : try textReader.string(), frame: frame, borderWidths: borderWidths,
			writes: try field["writes"].array().map(decodeWrite),
			borderOps: field.has("borderOps") ? try decodeBorderOps(try field["borderOps"]) : nil,
			scrollRange: field.has("scrollRange") ? try decodeRange(try field["scrollRange"]) : nil, lines: lines)
	}

	fileprivate static func decodeBorderOps(_ reader: Reader) throws -> BorderOps {
		let f = try reader.object(["origin", "size", "widths", "ops"])
		let origin = try f["origin"].object(["x", "y"])
		_ = try f["size"].object(["width", "height"])
		guard try f["widths"].array().count == 4 else { throw PayloadError(path: reader.path + ".widths", reason: "expected four sides") }
		let ops = try f["ops"].array().map { op -> BorderOps.Op in
			let o = try op.object(["op", "side", "alpha", "antialias", "points"])
			let kind = try o["op"].string()
			let points = try o["points"].array().map { try $0.number() }
			let side = Int(try o["side"].number())
			let shaped: Bool
			switch kind {
			case "begin-layer", "end-layer", "save", "restore": shaped = points.isEmpty
			case "clip": shaped = points.count >= 6 && points.count % 2 == 0
			case "fill": shaped = points.count >= 6 && points.count % 2 == 0 && (0...3).contains(side)
			case "dot": shaped = points.count == 3 && (0...3).contains(side)
			default: throw PayloadError(path: op.path, reason: "unknown border operation \(kind)")
			}
			guard shaped else { throw PayloadError(path: op.path, reason: "\(kind) has the wrong points or side") }
			return BorderOps.Op(op: kind, side: side, alpha: try o["alpha"].number(), antialias: try o["antialias"].bool(), points: points)
		}
		return BorderOps(originX: try origin["x"].number(), originY: try origin["y"].number(), ops: ops)
	}

	private static func decodeWrite(_ write: Reader) throws -> StyleWrite {
		let kind = try write.field("kind").string()
		let expectKey = { (fields: Fields, key: String) throws in
			let actual = try fields["key"].string()
			guard actual == key else { throw PayloadError(path: write.path + ".key", reason: "\(kind) write with key \(actual), expected \(key)") }
		}
		switch kind {
		case "background-color", "text-color":
			let f = try write.object(["kind", "color", "key"])
			try expectKey(f, kind == "background-color" ? "backgroundColor" : "foregroundColor")
			let color = try decodeColor(try f["color"])
			return kind == "background-color" ? .backgroundColor(color) : .textColor(color)
		case "border-widths":
			try expectKey(try write.object(["kind", "key"]), "dragonBorder.widths")
			return .borderWidths
		case "border-styles":
			let f = try write.object(["kind", "styles", "key"])
			try expectKey(f, "dragonBorder.styles")
			return .borderStyles(try sides(f["styles"]).map { try $0.string() })
		case "border-colors":
			let f = try write.object(["kind", "colors", "key"])
			try expectKey(f, "dragonBorder.colors")
			return .borderColors(try sides(f["colors"]).map(decodeColor))
		case "border-radius":
			let f = try write.object(["kind", "lengths", "key"])
			try expectKey(f, "dragonRadius.radiiPx")
			let lengths = try f["lengths"].array()
			guard lengths.count == 8 else { throw PayloadError(path: write.path, reason: "border-radius needs 8 lengths") }
			return .borderRadius(try lengths.map { length in
				let l = try length.object(["percent", "value"])
				return (percent: try l["percent"].bool(), value: try l["value"].number())
			})
		case "font":
			let f = try write.object(["kind", "font", "key"])
			try expectKey(f, "font")
			let font = try f["font"].object(["family", "size", "specifiedSize", "absoluteSize"])
			_ = try font["specifiedSize"].object(["kind", "value"])
			_ = try font["absoluteSize"].bool()
			return .font(family: try font["family"].string(), size: try font["size"].number())
		case "synthetic-bold":
			let f = try write.object(["kind", "keys", "values", "key"])
			try expectKey(f, "syntheticBold")
			_ = try f["keys"].array().map { try $0.number() }
			_ = try f["values"].array().map { try $0.number() }
			return .syntheticBold
		case "scroll-container":
			let f = try write.object(["kind", "x", "y", "key"])
			try expectKey(f, "dragonScroll.range")
			return .scrollContainer(x: try f["x"].bool(), y: try f["y"].bool())
		case "padding-box-clip":
			try expectKey(try write.object(["kind", "key"]), "dragonClip.frame")
			return .paddingBoxClip
		case "scroll-indicators-hidden":
			try expectKey(try write.object(["kind", "key"]), "dragonScroll.indicators")
			return .scrollIndicatorsHidden
		case "scroll-bounce":
			let f = try write.object(["kind", "bounceX", "bounceY", "key"])
			try expectKey(f, "dragonScroll.bounce")
			return .scrollBounce(x: try f["bounceX"].bool(), y: try f["bounceY"].bool())
		case "clip-path-inset":
			let f = try write.object(["kind", "edges", "key"])
			try expectKey(f, "dragonClipPath.frame")
			let edges = try sides(f["edges"]).map { edge in
				let e = try edge.object(["value", "unit"])
				let unit = try e["unit"].string()
				guard unit == "px" || unit == "%" else { throw PayloadError(path: edge.path + ".unit", reason: "clip-path inset unit \(unit) is not px or %") }
				return (value: try e["value"].number(), percent: unit == "%")
			}
			return .clipPathInset(edges)
		case "clip-text":
			let f = try write.object(["kind", "texts", "key"])
			try expectKey(f, "dragonClipText.exposed")
			_ = try f["texts"].array().map { try $0.string() }
			return .clipText
		case "paint-order":
			let f = try write.object(required: ["kind", "host", "bucket", "rank", "index", "key"], optional: ["layer", "z"])
			try expectKey(f, "dragonStacking.order")
			_ = try f["index"].number()
			let z = f.has("z") ? try f["z"] : nil
			return .paintOrder(
				host: try f["host"].string(), bucket: Int(try f["bucket"].number()), rank: Int(try f["rank"].number()),
				layer: f.has("layer") ? try f["layer"].string() : nil, z: try z.flatMap { $0.isNull ? nil : try $0.number() })
		case "box-shadow":
			let f = try write.object(["kind", "shadows", "key"])
			try expectKey(f, "dragonShadow.shadows")
			return .boxShadow(try f["shadows"].array().map { shadow in
				let s = try shadow.object(["inset", "x", "y", "blur", "spread", "color"])
				return BoxShadow.Shadow(
					inset: try s["inset"].bool(), x: try s["x"].number(), y: try s["y"].number(), blur: try s["blur"].number(),
					spread: try s["spread"].number(), color: try decodeColor(try s["color"]))
			})
		case "checkbox":
			let f = try write.object(["kind", "checked", "colors", "key"])
			try expectKey(f, "dragonCheckbox")
			// The initial checkedness; the runtime keeps the live one, which a tap changes and a re-render does not reset.
			_ = try f["checked"].bool()
			let colors = try f["colors"].object(["unchecked", "checked"])
			let off = try colors["unchecked"].object(["background", "border"])
			let on = try colors["checked"].object(["background", "fill", "check"])
			return .checkbox(CheckboxColors(
				uncheckedBackground: try decodeColor(off["background"]), uncheckedBorder: try decodeColor(off["border"]),
				checkedBackground: try decodeColor(on["background"]), fill: try decodeColor(on["fill"]), check: try decodeColor(on["check"])))
		case "visibility":
			let f = try write.object(["kind", "value", "canvas", "key"])
			try expectKey(f, "visibility")
			let value = try f["value"].string()
			guard ["visible", "hidden", "collapse"].contains(value) else { throw PayloadError(path: write.path + ".value", reason: "visibility \(value) is not visible, hidden or collapse") }
			_ = try f["canvas"].bool()
			return .visibility(value)
		case "runtime-image":
			let f = try write.object(required: ["kind", "fit", "position", "layer", "pixelated", "absent", "key", "content"], optional: ["follows"])
			try expectKey(f, "dragonRuntimeImage")
			let follows = f.has("follows") ? try f["follows"].bool() : false
			let fit = try f["fit"].string()
			guard ["fill", "contain", "cover", "none", "scale-down"].contains(fit) else { throw PayloadError(path: write.path + ".fit", reason: "object-fit \(fit) is not a keyword Chrome has") }
			let axes = try f["position"].array()
			guard axes.count == 2 else { throw PayloadError(path: write.path + ".position", reason: "expected x and y") }
			let position = try axes.map { axis -> RuntimeImage.Position in
				let a = try axis.object(["kind", "value"])
				let kind = try a["kind"].string()
				guard kind == "px" || kind == "percent" else { throw PayloadError(path: axis.path + ".kind", reason: "\(kind) is not px or percent") }
				return RuntimeImage.Position(percent: kind == "percent", value: try a["value"].number())
			}
			_ = try f["layer"].bool()
			let absent = try f["absent"]
			var outline: RGBA?
			if !absent.isNull {
				let a = try absent.object(["color", "width"])
				guard try a["width"].number() == 1 else { throw PayloadError(path: absent.path + ".width", reason: "only a 1 device px no-image outline is drawn") }
				outline = try decodeColor(try a["color"])
			}
			let box = try f["content"]
			let content: Frame? = try box.isNull ? nil : {
				let c = try box.object(["x", "y", "width", "height"])
				return Frame(x: try c["x"].number(), y: try c["y"].number(), width: try c["width"].number(), height: try c["height"].number())
			}()
			return .runtimeImage(RuntimeImage(fit: fit, position: position, pixelated: try f["pixelated"].bool(), outline: outline, content: content, follows: follows))
		case "select-arrow":
			let f = try write.object(["kind", "color", "key"])
			try expectKey(f, "dragonSelectArrow")
			return .selectArrow(try decodeColor(try f["color"]))
		case "outline":
			let f = try write.object(["kind", "style", "width", "offset", "color", "tones", "radii", "layer", "key"])
			try expectKey(f, "dragonOutline.rings")
			let style = try f["style"].string()
			guard Outline.styles.contains(style) else { throw PayloadError(path: write.path + ".style", reason: "outline style \(style) has no native paint") }
			let width = try f["width"].number(), offset = try f["offset"].number()
			guard width > 0, width.isFinite, offset.isFinite else { throw PayloadError(path: write.path, reason: "outline width \(width) or offset \(offset) is out of range") }
			let threeD = ["groove", "ridge", "inset", "outset"].contains(style)
			var tones: (light: RGBA, dark: RGBA)?
			if try !f["tones"].isNull {
				let pair = try f["tones"].array()
				guard pair.count == 2 else { throw PayloadError(path: write.path + ".tones", reason: "expected a lighter and a darker colour") }
				tones = (try decodeColor(pair[0]), try decodeColor(pair[1]))
			}
			guard (tones != nil) == threeD else { throw PayloadError(path: write.path + ".tones", reason: "a \(style) outline \(threeD ? "needs" : "has no") lighter and darker colours") }
			var radii: [(percent: Bool, value: Double)]?
			if try !f["radii"].isNull {
				let lengths = try f["radii"].array()
				guard lengths.count == 8 else { throw PayloadError(path: write.path + ".radii", reason: "an outline's radii are 8 lengths") }
				radii = try lengths.map { length in
					let l = try length.object(["percent", "value"])
					return (percent: try l["percent"].bool(), value: try l["value"].number())
				}
			}
			return .outline(Outline(
				style: style, width: width, offset: offset, color: try decodeColor(try f["color"]), tones: tones, radii: radii,
				layer: try f["layer"].string()))
		case "transform":
			let f = try write.object(["kind", "ops", "origin", "key"])
			try expectKey(f, "dragonTransform")
			let functions = try f["ops"].array().map { op -> TransformFunction in
				let o = try op.object(["fn", "x", "y", "angle", "sx", "sy"])
				let fn = try o["fn"].string()
				guard transformFunctions.contains(fn) else { throw PayloadError(path: op.path + ".fn", reason: "transform function \"\(fn)\" is not one of \(transformFunctions)") }
				return TransformFunction(
					fn: fn, x: try decodeLength(try o["x"]), y: try decodeLength(try o["y"]), angle: try o["angle"].number(), sx: try o["sx"].number(),
					sy: try o["sy"].number())
			}
			let origin = try f["origin"].object(["x", "y"])
			return .transform(StyleTransform(functions: functions, originX: try decodeLength(try origin["x"]), originY: try decodeLength(try origin["y"])))
		case "opacity":
			let f = try write.object(["kind", "opacity", "key"])
			try expectKey(f, "alpha")
			let opacity = try f["opacity"].number()
			guard opacity >= 0, opacity < 1 else { throw PayloadError(path: write.path + ".opacity", reason: "opacity \(opacity) is not in [0, 1)") }
			return .opacity(opacity)
		case "opacity-group":
			let f = try write.object(required: ["kind", "opacity", "backdrop", "painters", "key"], optional: ["after", "unstable"])
			try expectKey(f, "dragonGroup")
			let opacity = try f["opacity"].number()
			guard opacity > 0, opacity < 1 else { throw PayloadError(path: write.path + ".opacity", reason: "opacity-group opacity \(opacity) is not in (0, 1)") }
			return .opacityGroup(OpacityGroup(
				opacity: opacity, backdrop: try f["backdrop"].optionalString(), painters: try f["painters"].array().map { try $0.string() },
				after: f.has("after") ? try f["after"].string() : nil, unstable: f.has("unstable") ? try f["unstable"].array().map { try $0.string() } : []))
		default:
			throw PayloadError(path: write.path + ".kind", reason: "unknown style write kind \"\(kind)\"")
		}
	}

	private static func decodeLength(_ reader: Reader) throws -> TransformLength {
		let l = try reader.object(["kind", "px", "percent"])
		let kind = try l["kind"].string()
		guard ["px", "percent", "calc"].contains(kind) else { throw PayloadError(path: reader.path + ".kind", reason: "transform length kind \"\(kind)\" is not px, percent or calc") }
		return TransformLength(kind: kind, px: try l["px"].number(), percent: try l["percent"].number())
	}

	private static func sides(_ reader: Reader) throws -> [Reader] {
		let items = try reader.array()
		guard items.count == 4 else { throw PayloadError(path: reader.path, reason: "expected 4 sides") }
		return items
	}

	private static func decodeColor(_ reader: Reader) throws -> RGBA {
		let c = try reader.object(["r", "g", "b", "alpha"])
		return RGBA(r: try c["r"].number(), g: try c["g"].number(), b: try c["b"].number(), alpha: try c["alpha"].number())
	}
}

/// A list whose rows a phone lays out (Dragon's `planRepeats`): the box its rows hang from and one row's top boxes, by Dragon id.
public struct PlanRepeat: Sendable, Equatable {
	public let id: String
	public let parent: String
	public let template: [String]
	/// The list whose row template holds this one: it has a copy, and its parent box a copy, in each row of that list.
	public var `in`: String? = nil
}

/// One shown copy of a list: the box its rows hang from, the key its rows are listed by in `shownRows`, and the keys of the
/// outer rows it sits in, each followed by `@`, which prefix its rows' copies and row keys.
struct ListCopy {
	let parent: String
	let rows: String
	let prefix: String
}

extension StyleExport {
	/// Each copy of `list` the page shows: one for a list outside any row, else one per shown row of its outer list's copies.
	func copies(of list: PlanRepeat, _ shown: [String: [LaidOutRow]], parent: (PlanRepeat) -> String = { $0.parent }) -> [ListCopy] {
		guard let outerId = list.in else { return [ListCopy(parent: parent(list), rows: list.id, prefix: "")] }
		guard let outer = planRepeats.first(where: { $0.id == outerId }) else { return [] }
		return copies(of: outer, shown, parent: parent).flatMap { copy in
			(shown[copy.rows] ?? []).map { row in
				let at = "\(copy.prefix)\(row.key)"
				return ListCopy(parent: "\(parent(list))@\(at)", rows: "\(list.id)@\(at)", prefix: "\(at)@")
			}
		}
	}
}

/// A row a page shows now: its key, the assignment its own states reach from the page's, and its texts by text node id.
public struct LaidOutRow: Sendable, Equatable {
	public let key: String
	public let assignment: Int
	public let texts: [String: String]
	/// The row's own values of the slots its template's style reads, by slot id.
	public var slots: [String: Double] = [:]

	public init(key: String, assignment: Int, texts: [String: String], slots: [String: Double] = [:]) {
		self.key = key
		self.assignment = assignment
		self.texts = texts
		self.slots = slots
	}
}

/// Dragon's translated paint of an img whose src the app sets as it runs (layout paint.ts runtimeImagePaint), when the host links
/// Dragon: from object-fit, object-position, the content box in absolute layout units, the image's size in CSS px and the zoom, the
/// destination rect, the snapped content box and the part of the destination drawn (nil: none), each in absolute device px.
public enum RuntimeImagePaint {
	nonisolated(unsafe) public static var engine:
		((_ fit: String, _ position: [RuntimeImage.Position], _ content: Frame, _ width: Double, _ height: Double, _ zoom: Double) throws -> (dest: Frame, content: Frame, drawn: Frame?))?

	/// Where an image `width` x `height` CSS px is drawn in `place`, at `scale` device px per point.
	public static func paint(
		_ image: RuntimeImage, at place: RuntimeImagePlace, width: Double, height: Double, scale: Double
	) throws -> (dest: Frame, content: Frame, drawn: Frame?) {
		guard let engine else { throw PayloadError(path: "style", reason: "an image the app loads is placed by Dragon's paint, which this host does not link") }
		let u = dragonLayoutUnitsPerPx
		let c = place.content
		return try engine(
			image.fit, image.position, Frame(x: (c.x * u).rounded(), y: (c.y * u).rounded(), width: (c.width * u).rounded(), height: (c.height * u).rounded()),
			width, height, scale)
	}
}

/// A textarea's line pitch, its first baseline below a line's top, and its padding (top, right, bottom, left), in device px.
public struct TextAreaLines: Equatable, Sendable {
	public let pitch: Double
	public let above: Double
	public let insets: [Double]
}

/// A sticky box of a laid-out assignment: its export id, and its row as Dragon's plan layout wrote it (with Dragon's own id).
public struct StickyRow: Equatable, Sendable {
	public let id: String
	public let row: JSONValue
}
