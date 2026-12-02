#if canImport(UIKit)
import MarklessCore
import UIKit
#if canImport(DragonLayout)
import DragonLayout
#endif

/// A box's shadows as Dragon draws them: the outer shadows on a layer directly beneath the box in its superview's layer (so the
/// paint order is CSS's), the inset shadows on a layer at the bottom of the box's own, over its background and under its border.
@MainActor
final class ShadowLayers {
	/// No shadow; a shadow rastering off the main thread (the layers keep the last one drawn); or a shadow drawn.
	private enum State: Equatable {
		case none, rastering(BoxShadow), drawn(BoxShadow)

		var shadow: BoxShadow? {
			switch self {
			case .none: nil
			case let .rastering(s), let .drawn(s): s
			}
		}
	}

	private let outer = CALayer()
	private let inset = CALayer()
	private var state = State.none
	/// The outer bitmap's rect in points from the box's frame origin.
	private var outerRect = CGRect.zero

	init() {
		for layer in [outer, inset] {
			layer.magnificationFilter = .nearest
			layer.minificationFilter = .nearest
		}
		// Below the box's children, negative z-index ones included.
		inset.zPosition = -1_000_000
	}

	/// Draws the shadows of `shadow` when the box or anything beneath it moved or changed, and keeps the layers at the box. A shadow
	/// not rastered before is rastered off the main thread; the last one drawn stays until it lands.
	func apply(_ shadow: BoxShadow, to view: UIView) {
		if state.shadow != shadow {
			if let bitmaps = ShadowRasters.shared.kept(shadow) {
				draw(bitmaps, of: shadow)
			} else {
				move(to: .rastering(shadow))
				ShadowRasters.shared.request(shadow) { [weak self, weak view] bitmaps in
					guard let self, self.state == .rastering(shadow) else { return }
					self.draw(bitmaps, of: shadow)
					if let view { self.place(at: view) }
				}
			}
		}
		place(at: view)
	}

	private func draw(_ bitmaps: ShadowBitmaps, of shadow: BoxShadow) {
		CATransaction.begin()
		CATransaction.setDisableActions(true)
		outer.contents = bitmaps.outer.image
		outerRect = bitmaps.outer.rect
		inset.contents = bitmaps.inset.image
		inset.frame = bitmaps.inset.rect
		CATransaction.commit()
		move(to: .drawn(shadow))
	}

	private func place(at view: UIView) {
		CATransaction.begin()
		CATransaction.setDisableActions(true)
		if inset.superlayer !== view.layer { view.layer.insertSublayer(inset, at: 0) }
		CATransaction.commit()
		restack(beneath: view)
	}

	/// The one place the state changes; a raster lands only on the shadow it was started for, or one already kept.
	private func move(to next: State) {
		precondition(next != state, "shadow layers moved to the state they are in: \(next)")
		if case let .rastering(started) = state, case let .drawn(shadow) = next, shadow != started {
			precondition(ShadowRasters.shared.kept(shadow) != nil, "a raster of another shadow landed")
		}
		state = next
	}

	func restack(beneath view: UIView) {
		guard state != .none, let superlayer = view.layer.superlayer else { return }
		CATransaction.begin()
		CATransaction.setDisableActions(true)
		outer.isHidden = view.isHidden
		outer.zPosition = view.layer.zPosition
		outer.frame = outerRect.offsetBy(dx: view.frame.minX, dy: view.frame.minY)
		superlayer.insertSublayer(outer, below: view.layer)
		CATransaction.commit()
	}

	func remove() {
		outer.removeFromSuperlayer()
		inset.removeFromSuperlayer()
		if state != .none { move(to: .none) }
	}
}

/// Each shadow layer as a premultiplied image and its rect in points from the box's frame origin.
struct ShadowBitmaps: Sendable {
	var outer: (image: CGImage?, rect: CGRect)
	var inset: (image: CGImage?, rect: CGRect)

	var bytes: Int { (outer.image.map { $0.bytesPerRow * $0.height } ?? 0) + (inset.image.map { $0.bytesPerRow * $0.height } ?? 0) }
}

/// Each distinct shadow rastered once, off the main thread, and kept while it fits in `maxBytes`. The key is the painter's whole
/// input, positions included: it rasters in Chrome's tiles, so the same box elsewhere on the page is not the same pixels.
@MainActor
final class ShadowRasters {
	static let shared = ShadowRasters(maxBytes: 64 << 20)

	private let maxBytes: Int
	/// One raster at a time, below the main thread: the painter allocates heavily, and the page's own work comes first.
	private nonisolated let queue = DispatchQueue(label: "markless-shadow", qos: .utility)
	private var kept: [BoxShadow: ShadowBitmaps] = [:]
	/// Kept shadows, least recently used first.
	private var order: [BoxShadow] = []
	private var keptBytes = 0
	private var waiting: [BoxShadow: [(ShadowBitmaps) -> Void]] = [:]

	init(maxBytes: Int) { self.maxBytes = maxBytes }

	func kept(_ shadow: BoxShadow) -> ShadowBitmaps? {
		guard let bitmaps = kept[shadow] else { return nil }
		if let at = order.firstIndex(of: shadow) { order.append(order.remove(at: at)) }
		return bitmaps
	}

	/// Rasters `shadow` off the main thread and gives its layers to `landed` on it; one raster per shadow in flight.
	func request(_ shadow: BoxShadow, landed: @escaping (ShadowBitmaps) -> Void) {
		if waiting[shadow] != nil { return waiting[shadow]!.append(landed) }
		waiting[shadow] = [landed]
		queue.async {
			let result = Result { try rasterShadow(shadow) }
			DispatchQueue.main.async {
				MainActor.assumeIsolated {
					let bitmaps: ShadowBitmaps
					do { bitmaps = try result.get() } catch { hostFailed("\(error)") }
					self.keep(shadow, bitmaps)
					for done in self.waiting.removeValue(forKey: shadow) ?? [] { done(bitmaps) }
				}
			}
		}
	}

	private func keep(_ shadow: BoxShadow, _ bitmaps: ShadowBitmaps) {
		if let old = kept.updateValue(bitmaps, forKey: shadow) {
			keptBytes -= old.bytes
			order.removeAll { $0 == shadow }
		}
		order.append(shadow)
		keptBytes += bitmaps.bytes
		while keptBytes > maxBytes, order.count > 1, let eldest = order.first {
			order.removeFirst()
			keptBytes -= kept.removeValue(forKey: eldest)?.bytes ?? 0
		}
	}
}

/// The outer and inset shadow layers of Dragon's translated paint-shadow.ts (its *Over layers: each shadow blitted onto the
/// backdrop as Chrome blits it), with the radii of its translated paint-radius.ts.
func rasterShadow(_ s: BoxShadow) throws -> ShadowBitmaps {
	#if canImport(DragonLayout)
	let radiusFaults = RadiusFaults(false, false)
	func shape(_ b: BoxShadow.Box) throws -> [Double] {
		try paintRadius_roundedShape(
			b.edges[0], b.edges[1], b.edges[2], b.edges[3], b.size[0], b.size[1], JsArray(b.borders),
			JsArray(b.radii.map { RadiusLength($0.percent, $0.value) }), s.dpr, radiusFaults
		).items
	}
	func fill(_ b: BoxShadow.Box, _ radii: [Double], at e: [Double]? = nil) -> BackdropFill {
		let e = e ?? b.edges
		return BackdropFill(
			e[0], e[1], e[2], e[3], JsArray(Array(radii[0..<8])), b.background.r, b.background.g, b.background.b, b.background.alpha)
	}
	let own = try shape(s.box)
	let fillRadii = try s.backdrop.map { try shape($0) }
	let backdrop = zip(s.backdrop, fillRadii).map { fill($0, $1) }
	let shadows = JsArray(s.shadows.map { ShadowInput($0.inset, $0.x, $0.y, $0.blur, $0.spread, $0.color.r, $0.color.g, $0.color.b, $0.color.alpha) })
	let faults = ShadowFaults(false, false, false)
	let e = s.box.edges
	var out = ShadowBitmaps(outer: (nil, .zero), inset: (nil, .zero))
	if s.hasOuter {
		let radii = Array(own[0..<8])
		// A box larger than its corners rasters a small box with the same corners, stretched (ShadowStretch says when it is exact).
		if let plan = ShadowStretch.plan(
			edges: e, radii: radii, shadows: s.shadows, dpr: s.dpr,
			backdrop: zip(s.backdrop, fillRadii).map { (edges: $0.edges, radii: Array($1[0..<8])) })
		{
			let small = plan.edges
			let moved = zip(s.backdrop, zip(fillRadii, plan.backdrop)).map { fill($0, $1.0, at: $1.1) }
			let layer = try paintShadow_outerShadowLayerOver(
				small[0], small[1], small[2], small[3], JsArray(radii), s.box.background.alpha == 255, shadows, s.dpr, faults, JsArray(moved))
			out.outer = try bitmap(layer, s, stretch: plan)
		} else {
			let layer = try paintShadow_outerShadowLayerOver(
				e[0], e[1], e[2], e[3], JsArray(radii), s.box.background.alpha == 255, shadows, s.dpr, faults, JsArray(backdrop))
			out.outer = try bitmap(layer, s)
		}
	}
	if s.hasInset {
		let layer = try paintShadow_insetShadowLayerOver(
			e[0], e[1], e[2], e[3], JsArray(s.box.borders), JsArray(Array(own[8..<16])), shadows, s.dpr, faults,
			JsArray(backdrop + [fill(s.box, own)]))
		out.inset = try bitmap(layer, s)
	}
	return out
	#else
	throw HostError("box-shadow is rastered by Dragon's translated painter, which this build does not link")
	#endif
}

#if canImport(DragonLayout)
/// A layer as an image and its rect; a small box's layer stretched to its box when `stretch` is given.
private func bitmap(_ layer: ShadowLayer, _ s: BoxShadow, stretch: ShadowStretch? = nil) throws -> (image: CGImage?, rect: CGRect) {
	var w = Int(layer.right - layer.left), h = Int(layer.bottom - layer.top)
	var rgba = layer.rgba.items
	if w > 0, h > 0 {
		guard rgba.count == w * h * 4 else { throw HostError("a shadow layer of \(rgba.count) bytes is not \(w)x\(h) RGBA") }
		if let stretch {
			rgba = stretch.stretch(rgba, left: Int(layer.left), top: Int(layer.top), width: w, height: h)
			w += stretch.dx
			h += stretch.dy
		}
	}
	let rect = CGRect(
		x: (layer.left - s.originX) / s.dpr, y: (layer.top - s.originY) / s.dpr, width: Double(w) / s.dpr, height: Double(h) / s.dpr)
	if w <= 0 || h <= 0 { return (nil, rect) }
	guard let space = CGColorSpace(name: CGColorSpace.sRGB), let provider = CGDataProvider(data: Data(rgba) as CFData),
		let image = CGImage(
			width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: w * 4, space: space,
			bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue), provider: provider, decode: nil,
			shouldInterpolate: false, intent: .defaultIntent)
	else { throw HostError("no sRGB image for a shadow layer") }
	return (image, rect)
}
#endif
#endif
