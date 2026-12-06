// Compiled with Dragon's translated harness (Harness.swift, Host.swift) into one module, so its internal entry point is reachable.
#if canImport(DragonLayout)
import DragonLayout
#endif
import Foundation

/// Dragon's on-device layout of a Markless page: `runMarklessLayout`, translated from Dragon's TypeScript.
public enum DragonPlan {
	public static func layout(_ line: String) -> String {
		do {
			return try harness_runMarklessLayout(JsString(line)).description
		} catch {
			return "[\"threw\"]"
		}
	}

	/// A page's plan read once by Dragon's harness (`parseMarklessPlan`), and the page's session (`newMarklessSession`) that every
	/// later layout of the page lays out in, one at a time.
	public final class Plan {
		/// nil when the reading threw (not a harness error): each layout from it answers ["threw"], as the whole line would.
		fileprivate let parsed: ParsedMarklessPlan?
		fileprivate var session: MarklessSession?
		fileprivate let lock = NSLock()
		/// The session keeps the rows answers it made with one shaper, so the page shapes through one, bound to each call's shaping.
		fileprivate let shaping = Shaping()
		fileprivate lazy var shaper = shaping.glyphShaper()

		/// For text that is not JSON the harness keeps no plan, and each layout from it gives the reason.
		public init(_ text: String) {
			parsed = try? harness_parseMarklessPlan(JsString(text))
			session = parsed.flatMap { try? harness_newMarklessSession($0) }
		}

		/// The plan as Dragon's build read it (`parseMarklessPlanScanned`); a file Dragon's reader refuses throws its reason.
		public init(scan bytes: Data) throws {
			let strs = JsArray<JsString>([]), nums = JsArray<Double>([]), places = JsArray<Double>([])
			let ops = try hostReadPlanScan([UInt8](bytes), strs, nums, places)
			parsed = try? harness_parseMarklessPlanScanned(ops, strs, nums, places)
			session = parsed.flatMap { try? harness_newMarklessSession($0) }
		}
	}

	/// `runMarklessLayoutInSession`: a layout line without its plan, laid out in the page's session; it answers as
	/// `runMarklessLayoutWithPlan` does.
	public static func layout(_ plan: Plan, _ line: String) -> String {
		plan.lock.lock()
		defer { plan.lock.unlock() }
		guard let session = plan.session else { return "[\"threw\"]" }
		do {
			return try harness_runMarklessLayoutInSession(JsString(line), session).description
		} catch {
			return "[\"threw\"]"
		}
	}

	/// `runMarklessRowsLayout`: the page with each list's rows in it. Text the build did not record is shaped by `shape`: face, size
	/// in device px, text, start and end (UTF-16 offsets), language and Dragon's feature integers, giving Dragon's glyph records.
	public static func rowsLayout(
		_ line: String, shape: @escaping (String, Double, String, Int, Int, String, [Double]) throws -> [Double]
	) -> String {
		rowsLayout(shape: shape) { try harness_runMarklessRowsLayout(JsString(line), $0) }
	}

	/// `runMarklessRowsLayoutInSession`: as `rowsLayout`, for a line without its plan, laid out in the page's session.
	public static func rowsLayout(
		_ plan: Plan, _ line: String, shape: @escaping (String, Double, String, Int, Int, String, [Double]) throws -> [Double]
	) -> String {
		plan.lock.lock()
		defer { plan.lock.unlock() }
		guard let parsed = plan.parsed, let session = plan.session else { return "[\"threw\"]" }
		let out = plan.shaping.run(shape) { try harness_runMarklessRowsLayoutInSession(JsString(line), session, plan.shaper) }
		// The session kept the refused layout's answer, which no longer names the reason: a new session lays it out again.
		if plan.shaping.refused != nil { plan.session = try? harness_newMarklessSession(parsed) }
		return out
	}

	private static func rowsLayout(
		shape: @escaping (String, Double, String, Int, Int, String, [Double]) throws -> [Double], run: (GlyphShaper) throws -> JsString
	) -> String {
		let shaping = Shaping()
		return shaping.run(shape) { try run(shaping.glyphShaper()) }
	}

	/// The shaping of one rows layout: the host's shaper while the layout runs, and the reason it refused, if it did.
	fileprivate final class Shaping {
		private var shape: ((String, Double, String, Int, Int, String, [Double]) throws -> [Double])?
		private(set) var refused: String?

		func glyphShaper() -> GlyphShaper {
			GlyphShaper({ [unowned self] face, size, text, start, end, _, rtl, language, features in
				do {
					if rtl { throw RowShapingError(description: "right-to-left text in a row is not shaped on iOS yet") }
					guard let shape = self.shape else { throw RowShapingError(description: "a row was shaped outside its layout") }
					return JsArray(try shape(face.description, size, text.description, Int(start), Int(end), language.description, features.items))
				} catch {
					self.refused = "\(error)"
					throw error
				}
			}, { _, _, _, _, _, _ in JsString("") })
		}

		/// The translated harness turns any error into ["threw"]; the shaper's own reason is kept to report it by name. The host's
		/// shaper is held only while `run` runs, so a kept session does not keep its screen alive.
		func run(_ shape: @escaping (String, Double, String, Int, Int, String, [Double]) throws -> [Double], _ layout: () throws -> JsString) -> String {
			self.shape = shape
			refused = nil
			defer { self.shape = nil }
			let out: String
			do {
				out = try layout().description
			} catch {
				out = "[\"threw\"]"
			}
			if let refused {
				let escaped = refused.map { $0 == "\\" ? "\\\\" : $0 == "\"" ? "\\\"" : String($0) }.joined()
				return "[\"harness-error\",\"\(escaped)\"]"
			}
			return out
		}
	}

	/// `runtimeImagePaint` for an img whose src is set at run time, without its leaf, which it reads only for object-fit and
	/// object-position: `position` x then y (a percent, or CSS px zoomed as the zoomed leaf's), `content` the content box in
	/// absolute layout units. Gives the destination, the snapped content box and the drawn part (NaN when none), device px.
	public static func runtimeImagePaint(
		fit: String, position: [(percent: Bool, value: Double)], content: [Double], width: Double, height: Double, zoom: Double
	) throws -> [Double] {
		let axis = { (p: (percent: Bool, value: Double)) throws -> U_LengthCalc_Percent_Px in
			p.percent ? Percent(JsString("percent"), p.value) : try environment_lengthPx(Px(JsString("px"), p.value), zoom)
		}
		let w = try units_fromCssPx(units_zoomCssPx(width, zoom))
		let h = try units_fromCssPx(units_zoomCssPx(height, zoom))
		let natural = NaturalSizing(w, h, w > 0 && h > 0 ? LayoutRatio(w, h) : nil)
		let box = ObjectRect(content[0], content[1], content[2], content[3])
		let dest = try replaced_objectFitRect(box, natural, JsString(fit), ObjectPosition(try axis(position[0]), try axis(position[1])), block_NO_ENGINE_FAULTS)
		let rect = { (r: PixelRect) in [r.x, r.y, r.width, r.height] }
		return rect(try replaced_pixelSnappedRect(dest)) + rect(try replaced_pixelSnappedRect(box))
			+ (try replaced_drawnObjectRect(dest, box).map(rect) ?? [.nan, .nan, .nan, .nan])
	}

	/// `runtimeImageScrollShift`: how far the page's scroll offset moves when an img that follows its image changes height from
	/// `was` to `now` (all in one unit), its top at `top`: by the change when it lay wholly above a non-zero offset, else 0.
	public static func runtimeImageScrollShift(offset: Double, top: Double, was: Double, now: Double) throws -> Double {
		try replaced_runtimeImageScrollShift(offset, top, was, now)
	}

	/// `runMarklessAnimation`: a page's animation events and frame from its export's animator tables, over every step so far.
	public static func animation(_ line: String) -> String {
		do {
			return try harness_runMarklessAnimation(JsString(line)).description
		} catch {
			return "[\"threw\"]"
		}
	}

	/// POSX-s scroll: `runMarklessSticky`, each sticky box's shift at the page's scroll offset.
	public static func sticky(_ line: String) -> String {
		do {
			return try harness_runMarklessSticky(JsString(line)).description
		} catch {
			return "[\"threw\"]"
		}
	}

	/// Dragon's translated library cases; `rt-band` looks a page's `@media` band up by its size.
	public static func library(_ line: String) -> String {
		do {
			return try harness_runLibraryCase(JsString(line)).description
		} catch {
			return "[\"threw\"]"
		}
	}
}

/// Dragon's translated paint math for a box's transform and a pre-composited opacity group; a length is (kind, px, percent).
extension DragonPlan {
	public typealias Length = (kind: String, px: Double, percent: Double)

	/// A transform at a border box of `width` x `height` CSS px, as the affine matrix [a, b, c, d, tx, ty] about the box's centre
	/// (UIKit's anchor point): paint-transform.ts with the platform's sin and cos.
	public static func transformMatrix(
		_ functions: [(fn: String, x: Length, y: Length, angle: Double, sx: Double, sy: Double)], originX: Length, originY: Length,
		width: Double, height: Double
	) throws -> [Double] {
		let length = { (l: Length) in LengthValue(JsString(l.kind), l.px, l.percent) }
		let ops = functions.map { TransformOp(JsString($0.fn), length($0.x), length($0.y), $0.angle, $0.sx, $0.sy) }
		let trig = Trig({ Foundation.sin($0) }, { Foundation.cos($0) })
		let m = try paintTransform_paintTransformMatrix(JsArray(ops), TransformOrigin(length(originX), length(originY)), width, height, trig)
		let about = try paintTransform_transformAboutPoint(m, width / 2, height / 2)
		return [about.a, about.b, about.c, about.d, about.e, about.f]
	}

	/// Chrome's paint alpha byte of an opacity (paint.ts).
	public static func opacityAlpha8(_ opacity: Double) throws -> Double { try paint_opacityAlpha8(opacity) }

	/// One pixel of a group's layer (premultiplied RGBA bytes) over its backdrop at the alpha byte `a8`, packed as r | g << 8 | b << 16 | a << 24.
	public static func groupComposite(
		_ lr: Double, _ lg: Double, _ lb: Double, _ la: Double, _ dr: Double, _ dg: Double, _ db: Double, _ da: Double, _ a8: Double, fold: Bool
	) throws -> Double {
		try paintGroup_groupComposite(lr, lg, lb, la, dr, dg, db, da, a8, fold)
	}

	/// The same pixel when Chrome composites the group in a layer of its own (after a sticky box on a page that scrolls).
	public static func groupCompositeLayered(
		_ lr: Double, _ lg: Double, _ lb: Double, _ la: Double, _ dr: Double, _ dg: Double, _ db: Double, _ da: Double, _ a8: Double
	) throws -> Double {
		try paintGroup_groupCompositeLayered(lr, lg, lb, la, dr, dg, db, da, a8)
	}
}

/// A row's text this host cannot shape as the build does.
struct RowShapingError: Error, CustomStringConvertible {
	let description: String
}
