/// An outer shadow layer drawn as a small box's layer stretched: the small box has the big box's corners, and its layer, with one
/// column and one row repeated, is the big box's layer byte for byte. Dragon's painter then rasters only the small layer, whose
/// cost does not grow with the box.
///
/// It is exact when the layer away from the corners is the same in every column and row, and the right and bottom parts of the
/// small layer are the big layer's moved by whole pixels:
/// - every outer shadow is blurred (blur x dpr at least 1; an unblurred one is an antialiased path whose float rounding moves with
///   the box), has no spread (a spread rounded corner's radii depend on the box's size), and its device offsets are short binary
///   fractions, so each edge the painter places in float lands on the same fraction wherever it is;
/// - the box's edges are whole device px, and with the pad below `exactBelow` (a float's 24 bits hold 1/256 steps only there);
/// - each backdrop fill's edges and corner boxes lie before the stretched column and row or beyond them, never across.
/// Fuzzed against the full raster in Dragon's painter (paint-shadow.ts) and compared byte for byte on both phones.
public struct ShadowStretch: Equatable, Sendable {
	/// The small box's border box edges (left, top, right, bottom) in page device px.
	public let edges: [Double]
	/// Each backdrop fill's edges for the small box, in the backdrop's order.
	public let backdrop: [[Double]]
	/// The page device px column and row that are repeated, and how many more times each is.
	public let x: Int, dx: Int, y: Int, dy: Int

	/// The stretch of a box's outer shadow layer, or nil when the small layer stretched would not be exact or no smaller. The box
	/// edges and radii (device px, the painter's own: radii x then y, top left first) and each fill's are those passed to the
	/// painter.
	public static func plan(
		edges: [Double], radii: [Double], shadows: [BoxShadow.Shadow], dpr: Double, backdrop: [(edges: [Double], radii: [Double])]
	) -> ShadowStretch? {
		guard edges.count == 4, radii.count == 8, edges.allSatisfy({ $0 == $0.rounded() }) else { return nil }
		let outer = shadows.filter { !$0.inset }
		guard !outer.isEmpty else { return nil }
		let maxRadius = radii.max() ?? 0
		// Each length the pad adds up is checked in range before it becomes an Int; anything past exactBelow is refused anyway.
		guard maxRadius >= 0, maxRadius < exactBelow else { return nil }
		var pad = 0
		for s in outer {
			let ox = Double(Float(s.x * dpr)), oy = Double(Float(s.y * dpr)), blur = Double(Float(s.blur * dpr))
			guard s.spread == 0, blur >= 1, blur < exactBelow, shortFraction(ox), shortFraction(oy) else { return nil }
			pad = max(pad, Int(maxRadius.rounded(.up)) + Int(max(abs(ox), abs(oy)).rounded(.up)) + 2 * Int(blur.rounded(.up)) + 8)
		}
		// Every float the painter places, an edge plus an offset or a tile's origin, stays in the reach of the layer.
		guard edges.allSatisfy({ abs($0) + Double(pad) < exactBelow }) else { return nil }
		let small = 2 * pad + 1
		let left = Int(edges[0]), top = Int(edges[1])
		let dx = Int(edges[2]) - left - small, dy = Int(edges[3]) - top - small
		guard dx > 0, dy > 0 else { return nil }
		let x = left + pad, y = top + pad
		var moved: [[Double]] = []
		for fill in backdrop {
			guard fill.edges.count == 4, fill.radii.count == 8 else { return nil }
			let rx = fill.radii[0..<4].max() ?? 0, ry = fill.radii[4..<8].max() ?? 0
			let e = fill.edges
			guard let l = move(e[0], x, dx), let r = move(e[2], x, dx), let t = move(e[1], y, dy), let b = move(e[3], y, dy) else { return nil }
			// A rounded fill's corner boxes stay on the side of their edge.
			if rx > 0, move(e[0] + rx, x, dx) != l + rx || move(e[2] - rx, x, dx) != r - rx { return nil }
			if ry > 0, move(e[1] + ry, y, dy) != t + ry || move(e[3] - ry, y, dy) != b - ry { return nil }
			moved.append([l, t, r, b])
		}
		return ShadowStretch(edges: [edges[0], edges[1], edges[2] - Double(dx), edges[3] - Double(dy)], backdrop: moved, x: x, dx: dx, y: y, dy: dy)
	}

	/// A coordinate kept before the stretch at `at`, moved back by `d` beyond it, or nil across it.
	private static func move(_ v: Double, _ at: Int, _ d: Int) -> Double? {
		if v <= Double(at) { return v }
		if v >= Double(at + d + 1) { return v - Double(d) }
		return nil
	}

	/// The device px below which a float holds every multiple of 1/256 exactly (24 bits: 16 whole, 8 fractional), with one bit
	/// to spare for the tile translates the painter adds.
	static let exactBelow: Double = 32768

	/// Whether an offset is a multiple of 1/256 (a float sum with a whole device px edge below `exactBelow` is then exact).
	private static func shortFraction(_ v: Double) -> Bool {
		(v * 256).rounded() == v * 256 && abs(v) < 4096
	}

	/// The small layer (RGBA, `width` x `height` from page device px `left`, `top`) stretched to the big box's: column `x` and row
	/// `y` repeated `dx` and `dy` more times.
	public func stretch(_ rgba: [UInt8], left: Int, top: Int, width w: Int, height h: Int) -> [UInt8] {
		let cx = x - left, cy = y - top
		precondition(rgba.count == 4 * w * h && cx >= 0 && cx < w && cy >= 0 && cy < h, "a shadow stretch outside its small layer")
		let bw = w + dx, bh = h + dy, row = 4 * bw
		var out = [UInt8](repeating: 0, count: row * bh)
		out.withUnsafeMutableBufferPointer { o in
			rgba.withUnsafeBufferPointer { s in
				let o = o.baseAddress!, s = s.baseAddress!
				for sy in 0..<h {
					let to = o + row * (sy <= cy ? sy : sy + dy)
					let from = s + 4 * w * sy
					to.update(from: from, count: 4 * (cx + 1))
					for k in 1...dx { (to + 4 * (cx + k)).update(from: from + 4 * cx, count: 4) }
					(to + 4 * (cx + 1 + dx)).update(from: from + 4 * (cx + 1), count: 4 * (w - cx - 1))
				}
				for k in 1...dy { (o + row * (cy + k)).update(from: o + row * cy, count: row) }
			}
		}
		return out
	}
}
