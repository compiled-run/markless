import { triangulate } from './triangulation.ts';

/** Points spread over a box by moving each, round by round, to the middle of its neighbours in a triangulation. */
export function relaxedPoints(count: number, rounds: number, width: number, height: number) {
	const xs: number[] = [];
	const ys: number[] = [];
	for (let i = 0; i < count; i++) {
		xs.push(((i * 0.618034) % 1) * width);
		ys.push(((i * 0.381966 + i * i * 0.0001) % 1) * height);
	}
	for (let round = 0; round < rounds; round++) {
		const sumX = new Float64Array(count);
		const sumY = new Float64Array(count);
		const seen = new Uint32Array(count);
		const triangles = triangulate(xs, ys);
		for (let t = 0; t < triangles.length; t += 3)
			for (let k = 0; k < 3; k++) {
				const at = triangles[t + k]!;
				const next = triangles[t + ((k + 1) % 3)]!;
				sumX[at]! += xs[next]!;
				sumY[at]! += ys[next]!;
				seen[at]! += 1;
			}
		for (let i = 0; i < count; i++) {
			if (seen[i] === 0) continue;
			xs[i] = Math.min(width, Math.max(0, (xs[i]! + sumX[i]! / seen[i]!) / 2));
			ys[i] = Math.min(height, Math.max(0, (ys[i]! + sumY[i]! / seen[i]!) / 2));
		}
	}
	return new Float32Array(xs.flatMap((x, i) => [x, ys[i]!]));
}
