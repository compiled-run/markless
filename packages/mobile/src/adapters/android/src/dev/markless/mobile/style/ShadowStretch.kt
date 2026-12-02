package dev.markless.mobile.style

import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.round

/**
 * An outer shadow layer drawn as a small box's layer stretched: the small box has the big box's corners, and its layer, with one
 * column and one row repeated, is the big box's layer byte for byte. Dragon's painter then rasters only the small layer, whose
 * cost does not grow with the box.
 *
 * It is exact when the layer away from the corners is the same in every column and row, and the right and bottom parts of the
 * small layer are the big layer's moved by whole pixels:
 * - every outer shadow is blurred (blur x dpr at least 1; an unblurred one is an antialiased path whose float rounding moves with
 *   the box), has no spread (a spread rounded corner's radii depend on the box's size), and its device offsets are short binary
 *   fractions, so each edge the painter places in float lands on the same fraction wherever it is;
 * - the box's edges are whole device px, and with the pad below [EXACT_BELOW] (a float's 24 bits hold 1/256 steps only there);
 * - each backdrop fill's edges and corner boxes lie before the stretched column and row or beyond them, never across.
 * Fuzzed against the full raster in Dragon's painter (paint-shadow.ts) and compared byte for byte on both phones.
 *
 * [edges] are the small box's (left, top, right, bottom) and [backdrop] each fill's edges for it, in page device px; column [x]
 * and row [y] are repeated [dx] and [dy] more times.
 */
data class ShadowStretch(val edges: List<Double>, val backdrop: List<List<Double>>, val x: Int, val dx: Int, val y: Int, val dy: Int) {
	/** The small layer (RGBA, [w] x [h] from page device px [left], [top]) stretched to the big box's. */
	fun stretch(rgba: ByteArray, left: Int, top: Int, w: Int, h: Int): ByteArray {
		val cx = x - left
		val cy = y - top
		require(rgba.size == 4 * w * h && cx in 0 until w && cy in 0 until h) { "a shadow stretch outside its small layer" }
		val row = 4 * (w + dx)
		val out = ByteArray(row * (h + dy))
		for (sy in 0 until h) {
			val to = row * (if (sy <= cy) sy else sy + dy)
			val from = 4 * w * sy
			System.arraycopy(rgba, from, out, to, 4 * (cx + 1))
			for (k in 1..dx) System.arraycopy(rgba, from + 4 * cx, out, to + 4 * (cx + k), 4)
			System.arraycopy(rgba, from + 4 * (cx + 1), out, to + 4 * (cx + 1 + dx), 4 * (w - cx - 1))
		}
		for (k in 1..dy) System.arraycopy(out, row * cy, out, row * (cy + k), row)
		return out
	}

	companion object {
		/**
		 * The stretch of a box's outer shadow layer, or null when the small layer stretched would not be exact or no smaller. The
		 * box edges and radii (device px, the painter's own: radii x then y, top left first) and each fill's (edges to radii) are
		 * those passed to the painter.
		 */
		fun plan(edges: List<Double>, radii: List<Double>, shadows: List<Shadow>, dpr: Double, backdrop: List<Pair<List<Double>, List<Double>>>): ShadowStretch? {
			if (edges.size != 4 || radii.size != 8 || edges.any { it != round(it) }) return null
			val outer = shadows.filter { !it.inset }
			if (outer.isEmpty()) return null
			val maxRadius = radii.max()
			// Each length the pad adds up is checked in range before it becomes an Int; anything past EXACT_BELOW is refused anyway.
			if (!(maxRadius >= 0 && maxRadius < EXACT_BELOW)) return null
			var pad = 0
			for (s in outer) {
				val ox = (s.x * dpr).toFloat().toDouble()
				val oy = (s.y * dpr).toFloat().toDouble()
				val blur = (s.blur * dpr).toFloat().toDouble()
				if (s.spread != 0.0 || !(blur >= 1 && blur < EXACT_BELOW) || !shortFraction(ox) || !shortFraction(oy)) return null
				pad = max(pad, ceil(maxRadius).toInt() + ceil(max(abs(ox), abs(oy))).toInt() + 2 * ceil(blur).toInt() + 8)
			}
			// Every float the painter places, an edge plus an offset or a tile's origin, stays in the reach of the layer.
			if (edges.any { abs(it) + pad >= EXACT_BELOW }) return null
			val small = 2 * pad + 1
			val left = edges[0].toInt()
			val top = edges[1].toInt()
			val dx = edges[2].toInt() - left - small
			val dy = edges[3].toInt() - top - small
			if (dx <= 0 || dy <= 0) return null
			val x = left + pad
			val y = top + pad
			val moved = ArrayList<List<Double>>()
			for ((e, fr) in backdrop) {
				if (e.size != 4 || fr.size != 8) return null
				val rx = fr.subList(0, 4).max()
				val ry = fr.subList(4, 8).max()
				val l = move(e[0], x, dx) ?: return null
				val r = move(e[2], x, dx) ?: return null
				val t = move(e[1], y, dy) ?: return null
				val b = move(e[3], y, dy) ?: return null
				// A rounded fill's corner boxes stay on the side of their edge.
				if (rx > 0 && (move(e[0] + rx, x, dx) != l + rx || move(e[2] - rx, x, dx) != r - rx)) return null
				if (ry > 0 && (move(e[1] + ry, y, dy) != t + ry || move(e[3] - ry, y, dy) != b - ry)) return null
				moved.add(listOf(l, t, r, b))
			}
			return ShadowStretch(listOf(edges[0], edges[1], edges[2] - dx, edges[3] - dy), moved, x, dx, y, dy)
		}

		/** A coordinate kept before the stretch at [at], moved back by [d] beyond it, or null across it. */
		private fun move(v: Double, at: Int, d: Int): Double? = when {
			v <= at -> v
			v >= at + d + 1 -> v - d
			else -> null
		}

		/**
		 * The device px below which a float holds every multiple of 1/256 exactly (24 bits: 16 whole, 8 fractional), with one bit
		 * to spare for the tile translates the painter adds.
		 */
		const val EXACT_BELOW = 32768.0

		/** Whether an offset is a multiple of 1/256 (a float sum with a whole device px edge below [EXACT_BELOW] is then exact). */
		private fun shortFraction(v: Double): Boolean = round(v * 256) == v * 256 && abs(v) < 4096
	}
}
