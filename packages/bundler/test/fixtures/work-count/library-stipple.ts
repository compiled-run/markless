import { Delaunay } from 'd3-delaunay';

/** Points spread evenly over a box by Lloyd relaxation: each round moves every point to the middle of its cell. */
export function relaxedPoints(count: number, rounds: number, width: number, height: number) {
	const points = new Float64Array(count * 2);
	for (let i = 0; i < count; i++) {
		points[i * 2] = ((i * 0.618034) % 1) * width;
		points[i * 2 + 1] = ((i * 0.381966 + i * i * 0.0001) % 1) * height;
	}
	const delaunay = new Delaunay(points);
	for (let round = 0; round < rounds; round++) {
		const voronoi = delaunay.voronoi([0, 0, width, height]);
		for (let i = 0; i < count; i++) {
			const cell = voronoi.cellPolygon(i);
			if (!cell) continue;
			let x = 0;
			let y = 0;
			for (let k = 0; k < cell.length - 1; k++) {
				x += cell[k]![0];
				y += cell[k]![1];
			}
			points[i * 2] = x / (cell.length - 1);
			points[i * 2 + 1] = y / (cell.length - 1);
		}
		delaunay.update();
	}
	return new Float32Array(points);
}
