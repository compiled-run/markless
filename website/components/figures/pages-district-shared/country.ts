// An invented country: one coastline, twelve districts cut from it around seed points, and one patch at the south-west tip that should not be there. Numbers run in railway order from the Capitol. Frozen to country.art.ts by scripts/example-art/pages-district-country.ts.
export type P = [number, number];

export const VIEW = { w: 200, h: 150 } as const;

const COAST_POINTS: P[] = [
	[30, 34], [44, 27], [58, 31], [70, 23], [86, 25], [98, 19], [112, 23], [126, 21], [140, 29], [152, 27], [164, 35], [170, 46],
	[166, 56], [176, 64], [184, 74], [180, 86], [168, 89], [158, 82], [150, 88], [152, 100], [164, 108], [170, 120], [160, 132],
	[144, 136], [128, 130], [116, 138], [100, 140], [86, 134], [72, 138], [60, 132], [50, 124], [44, 130], [34, 141], [20, 143],
	[12, 134], [22, 124], [30, 114], [26, 102], [18, 92], [20, 80], [28, 70], [22, 58], [24, 46],
];

/** Where each district's number sits; the last seed is the patch with no number. */
export const SEEDS: { readonly number: string; readonly at: P }[] = [
	{ number: '1', at: [74, 64] },
	{ number: '2', at: [38, 74] },
	{ number: '3', at: [62, 42] },
	{ number: '4', at: [104, 36] },
	{ number: '5', at: [143, 42] },
	{ number: '6', at: [163, 66] },
	{ number: '7', at: [130, 68] },
	{ number: '8', at: [139, 95] },
	{ number: '9', at: [156, 120] },
	{ number: '10', at: [124, 116] },
	{ number: '11', at: [90, 114] },
	{ number: '12', at: [54, 106] },
	{ number: '', at: [26, 134] },
];

export const CAPITOL: P = [104, 84];

export const ISLANDS: { readonly at: P; readonly rx: number; readonly ry: number }[] = [
	{ at: [189, 104], rx: 5, ry: 3.5 },
	{ at: [184, 42], rx: 3.5, ry: 2.5 },
	{ at: [8, 110], rx: 3, ry: 4.5 },
];

const wobble = ([x, y]: P): P => [
	x + 1.5 * (Math.sin(x * 0.23 + y * 0.11) + 0.5 * Math.sin(x * 0.07 - y * 0.31 + 1.3)),
	y + 1.5 * (Math.sin(y * 0.19 - x * 0.13 + 0.7) + 0.5 * Math.sin(y * 0.05 + x * 0.27 + 2.1)),
];

/** Every segment cut into short steps and pushed by one smooth field, so a border two districts share bends the same for both. */
function natural(points: P[]): P[] {
	const out: P[] = [];
	points.forEach((a, i) => {
		const b = points[(i + 1) % points.length] ?? a;
		const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5));
		for (let k = 0; k < steps; k++) out.push(wobble([a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps]));
	});
	return out;
}

/** Keeps the part of `poly` nearer to `mine` than to `theirs`. */
function nearer(poly: P[], mine: P, theirs: P): P[] {
	const n: P = [theirs[0] - mine[0], theirs[1] - mine[1]];
	const m: P = [(mine[0] + theirs[0]) / 2, (mine[1] + theirs[1]) / 2];
	const side = (p: P) => (p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1];
	const out: P[] = [];
	poly.forEach((a, i) => {
		const b = poly[(i + 1) % poly.length] ?? a;
		const [sa, sb] = [side(a), side(b)];
		if (sa <= 0) out.push(a);
		if (sa * sb < 0) {
			const t = sa / (sa - sb);
			out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
		}
	});
	return out;
}

const round = (p: P): P => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];

export const COAST: P[] = natural(COAST_POINTS).map(round);

export const REGIONS = SEEDS.map((seed) => {
	const cell = SEEDS.reduce((poly, other) => (other === seed ? poly : nearer(poly, seed.at, other.at)), COAST_POINTS);
	const points = natural(cell).map(round);
	const clip = 'polygon(' + points.map(([x, y]) => `${((x / VIEW.w) * 100).toFixed(1)}% ${((y / VIEW.h) * 100).toFixed(1)}%`).join(',') + ')';
	return { number: seed.number, at: seed.at, points, clip };
});
