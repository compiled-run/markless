// Shaped like a triangulation library's: the module keeps a scratch array of edges that each insertion overwrites.
const EDGES = new Int32Array(1 << 14);

function inCircle(xs: number[], ys: number[], a: number, b: number, c: number, p: number) {
	const ax = xs[a]! - xs[p]!;
	const ay = ys[a]! - ys[p]!;
	const bx = xs[b]! - xs[p]!;
	const by = ys[b]! - ys[p]!;
	const cx = xs[c]! - xs[p]!;
	const cy = ys[c]! - ys[p]!;
	const det =
		(ax * ax + ay * ay) * (bx * cy - cx * by) -
		(bx * bx + by * by) * (ax * cy - cx * ay) +
		(cx * cx + cy * cy) * (ax * by - bx * ay);
	return det > 0;
}

/** Delaunay triangles of the points, three point indices each, by inserting one point at a time. */
export function triangulate(pointsX: readonly number[], pointsY: readonly number[]) {
	const count = pointsX.length;
	const xs = [...pointsX, -1e5, 1e5, 0];
	const ys = [...pointsY, -1e5, -1e5, 1e5];
	let triangles = [count, count + 1, count + 2];
	for (let p = 0; p < count; p++) {
		let edges = 0;
		const kept: number[] = [];
		for (let t = 0; t < triangles.length; t += 3) {
			const a = triangles[t]!;
			const b = triangles[t + 1]!;
			const c = triangles[t + 2]!;
			if (!inCircle(xs, ys, a, b, c, p)) {
				kept.push(a, b, c);
				continue;
			}
			EDGES.set([a, b, b, c, c, a], edges);
			edges += 6;
		}
		for (let e = 0; e < edges; e += 2) {
			let shared = false;
			for (let f = 0; f < edges && !shared; f += 2)
				shared = f !== e && EDGES[e] === EDGES[f + 1] && EDGES[e + 1] === EDGES[f];
			if (!shared) kept.push(EDGES[e]!, EDGES[e + 1]!, p);
		}
		triangles = kept;
	}
	const out: number[] = [];
	for (let t = 0; t < triangles.length; t += 3)
		if (triangles[t]! < count && triangles[t + 1]! < count && triangles[t + 2]! < count)
			out.push(triangles[t]!, triangles[t + 1]!, triangles[t + 2]!);
	return out;
}
