/** Circles for a bubble chart, pushed apart round by round until they stop overlapping: x, y and radius each. */
export function packedCircles(count: number, rounds: number) {
	const circles = Array.from({ length: count }, (_, i) => ({
		x: Math.cos(i) * i,
		y: Math.sin(i) * i,
		r: 4 + (i % 7) * 3,
	}));
	for (let round = 0; round < rounds; round++)
		for (let i = 0; i < count; i++)
			for (let j = i + 1; j < count; j++) {
				const a = circles[i]!;
				const b = circles[j]!;
				const dx = b.x - a.x;
				const dy = b.y - a.y;
				const distance = Math.hypot(dx, dy) || 1;
				const gap = distance - a.r - b.r;
				if (gap >= 0) continue;
				const push = gap / 2 / distance;
				a.x += dx * push;
				a.y += dy * push;
				b.x -= dx * push;
				b.y -= dy * push;
			}
	return circles.map(({ x, y, r }) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100, r]);
}

/** A table's rows: little work for its size. */
export function rows(count: number) {
	return Array.from({ length: count }, (_, id) => ({ id, label: `row ${id}` }));
}
