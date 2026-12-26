// The walking map for the Components "keep a component in its own file" take: the hills it shows, behind; the two printed sides of one fold-out sheet (the north half of the valley and the south half), with contours, grid, streams, a tarn, woods and footpaths; and the map symbols the components place (a campsite tent, a caravan site, a summit pillar).
import { arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf, seeded } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { GREEN, box, finish, onAccent } from './computed-chain-kit.ts';

const CONTOUR = '#c0844f';
const WATER = '#5d9fd6';
const PATH = '#4f9a48';
const GRID = '#7fb0d8';
const CAMP = '#3f7fc9';

const tint = (s: Sheet, poly: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly.map(([x, y]): P => [x + 0.3, y - 0.2]), true)}"/>`);

// Runs `marks` on the sheet and lifts what it drew out, filled in one colour in both themes.
function inColour(s: Sheet, colour: string, marks: () => void): string {
	const at = s.ink.length;
	marks();
	const out = `<path fill="${colour}" d="${s.ink.slice(at)}"/>`;
	s.ink = s.ink.slice(0, at);
	return out;
}

// A lumpy closed ring round a centre, for a contour.
function ring(c: P, rx: number, ry: number, seed: number, lump = 0.12): P[] {
	const rnd = seeded(seed);
	const k = [rnd(), rnd(), rnd(), rnd()].map((v) => v * Math.PI * 2);
	return Array.from({ length: 60 }, (_, i) => {
		const a = (i / 60) * Math.PI * 2;
		const f = 1 + lump * (Math.sin(a * 2 + k[0]!) * 0.6 + Math.sin(a * 3 + k[1]!) * 0.4 + Math.sin(a * 5 + k[2]!) * 0.2);
		return [c[0] + Math.cos(a) * rx * f, c[1] + Math.sin(a) * ry * f] as P;
	});
}

const inside = (pts: P[]) => pts.filter(([x, y]) => x > 3 && x < 297 && y > 3 && y < 197);

// Cuts a polyline into dashes.
function dashes(pts: P[], on: number, off: number): P[][] {
	const out: P[][] = [];
	let cur: P[] = [];
	let left = on;
	let drawing = true;
	for (let i = 1; i < pts.length; i++) {
		let [ax, ay] = pts[i - 1]!;
		const [bx, by] = pts[i]!;
		let seg = Math.hypot(bx - ax, by - ay);
		while (seg > 0) {
			const step = Math.min(seg, left);
			const t = step / seg;
			const nx = ax + (bx - ax) * t;
			const ny = ay + (by - ay) * t;
			if (drawing) {
				if (!cur.length) cur.push([ax, ay]);
				cur.push([nx, ny]);
			}
			[ax, ay] = [nx, ny];
			seg -= step;
			left -= step;
			if (left <= 0) {
				if (drawing && cur.length) out.push(cur);
				cur = [];
				drawing = !drawing;
				left = drawing ? on : off;
			}
		}
	}
	if (drawing && cur.length > 1) out.push(cur);
	return out;
}

interface Half {
	seed: number;
	hills: { c: P; rx: number; ry: number; rings: number }[];
	streams: P[][];
	tarn?: P[];
	woods: P[];
	paths: P[][];
}

// One printed side, 300 x 200: paper, grid every 50, contours (every fifth one heavier), water, woods, paths.
function side(h: Half): string {
	const s = sheet(h.seed);
	const paper = [box(0, 0, 300, 200)];
	let marks = '';

	marks += inColour(s, GRID, () => {
		for (let x = 50; x < 300; x += 50) draw(s, [[x, 2], [x, 198]], 0.45);
		for (let y = 50; y < 200; y += 50) draw(s, [[2, y], [298, y]], 0.45);
	});

	marks += inColour(s, CONTOUR, () => {
		for (const hill of h.hills)
			for (let k = 1; k <= hill.rings; k++) {
				const t = k / hill.rings;
				const pts = ring(hill.c, hill.rx * t, hill.ry * t, h.seed + k * 7 + hill.c[0]);
				const kept = inside(pts);
				const heavy = (hill.rings - k) % 5 === 0;
				if (kept.length === pts.length) draw(s, pts.concat([pts[0]!]), heavy ? 1.1 : 0.55);
				else {
					let run: P[] = [];
					for (const p of pts.concat([pts[0]!])) {
						if (p[0] > 3 && p[0] < 297 && p[1] > 3 && p[1] < 197) run.push(p);
						else {
							if (run.length > 1) draw(s, run, heavy ? 1.1 : 0.55);
							run = [];
						}
					}
					if (run.length > 1) draw(s, run, heavy ? 1.1 : 0.55);
				}
			}
	});

	if (h.tarn) tint(s, h.tarn, WATER);
	marks += inColour(s, WATER, () => {
		if (h.tarn) draw(s, h.tarn.concat([h.tarn[0]!]), 0.9);
		for (const stream of h.streams) draw(s, stream, 1);
	});

	marks += inColour(s, PATH, () => {
		for (const path of h.paths) for (const dash of dashes(path, 3.2, 2.4)) draw(s, dash, 0.9);
	});

	// Woods: little round trees in a patch.
	marks += onAccent(s, () => {
		for (const [x, y] of h.woods) {
			tint(s, ellipse(x, y, 3.2, 3, 10), GREEN);
			loop(s, ellipse(x, y, 3.2, 3, 10), 0.6);
			draw(s, [[x, y + 3], [x, y + 4.6]], 0.6);
		}
	});

	// The sheet's printed border and its edge.
	draw(s, box(3, 3, 297, 197).concat([[3, 3]]), 0.7);
	loop(s, box(0, 0, 300, 200), 1.5);

	return finish(s, '-2 -2 304 204', paper, marks);
}

function trees(c: P, rx: number, ry: number, seed: number): P[] {
	const rnd = seeded(seed);
	const out: P[] = [];
	for (let y = c[1] - ry; y <= c[1] + ry; y += 7)
		for (let x = c[0] - rx; x <= c[0] + rx; x += 7) {
			const dx = (x - c[0]) / rx;
			const dy = (y - c[1]) / ry;
			if (dx * dx + dy * dy < 1) out.push([x + (rnd() - 0.5) * 3, y + (rnd() - 0.5) * 3]);
		}
	return out;
}

const NORTH: Half = {
	seed: 9101,
	hills: [
		{ c: [92, 66], rx: 92, ry: 72, rings: 11 },
		{ c: [238, 40], rx: 70, ry: 52, rings: 8 },
	],
	streams: [
		[[150, 52], [158, 80], [152, 110], [164, 140], [160, 170], [170, 200]],
		[[206, 84], [190, 110], [168, 136]],
	],
	woods: trees([248, 150], 34, 22, 31),
	paths: [
		[[0, 150], [40, 140], [74, 112], [92, 70]],
		[[92, 70], [128, 90], [158, 112], [196, 120], [240, 104], [300, 112]],
		[[170, 200], [182, 170], [196, 120]],
	],
};

const SOUTH: Half = {
	seed: 9177,
	hills: [
		{ c: [228, 120], rx: 86, ry: 70, rings: 9 },
		{ c: [40, 186], rx: 60, ry: 40, rings: 5 },
	],
	streams: [
		[[170, 0], [164, 24], [150, 44], [128, 66]],
		[[96, 108], [84, 140], [92, 170], [80, 200]],
	],
	tarn: ring([120, 84], 27, 16, 5, 0.16),
	woods: trees([52, 56], 30, 24, 47),
	paths: [
		[[182, 0], [176, 30], [150, 52], [146, 70]],
		[[92, 92], [70, 110], [40, 120], [0, 116]],
		[[146, 74], [190, 96], [228, 122]],
	],
};

// The hills the map shows, seen from where the reader stands: 400 x 300, sky, two ridges, a cairn and grass.
function hills(): string {
	const s = sheet(9203);
	const paper: P[][] = [];
	const far: P[] = [[0, 96], [40, 70], [70, 80], [118, 40], [150, 58], [190, 52], [236, 26], [270, 50], [318, 44], [360, 70], [400, 60]];
	const near: P[] = [[0, 150], [60, 120], [110, 132], [170, 106], [240, 128], [300, 110], [360, 136], [400, 124]];
	draw(s, far, 1.3);
	shade(s, far.concat([[400, 120], [0, 120]]), -0.7, 4.2);
	draw(s, near, 1.5);
	for (let i = 0; i < 40; i++) {
		const x = (i * 37) % 400;
		const y = 160 + ((i * 53) % 130);
		draw(s, [[x, y], [x + 1.5, y - 4]], 0.6);
		draw(s, [[x + 3, y], [x + 3.5, y - 3]], 0.6);
	}
	// A cairn on the near ridge.
	for (const [x, y, r] of [[330, 118, 6], [324, 112, 5], [336, 112, 4.6], [330, 106, 4.4], [330, 100, 3.4]] as [number, number, number][]) {
		const stone = ellipse(x, y, r, r * 0.7, 14);
		paper.push(stone);
		loop(s, stone, 1);
	}
	// Clouds.
	for (const [x, y] of [[70, 24], [300, 14]] as P[]) draw(s, arc(x, y, 16, 6, 180, 360, 10).concat(arc(x + 18, y + 1, 10, 5, 200, 360, 8)), 0.9);
	return finish(s, '0 0 400 300', paper);
}

// Map symbols, 24 x 24 each, side by side: the campsite tent, the caravan site, the summit pillar.
function symbols(): string {
	const s = sheet(9251);
	const paper: P[][] = [];
	let marks = '';
	const tent: P[] = [[4, 19], [12, 5], [20, 19]];
	const caravan: P[] = [[26, 8], [42, 8], [45, 12], [45, 18], [26, 18]];
	const disc = ellipse(12, 12, 11, 11, 30);
	const disc2 = ellipse(36, 12, 11, 11, 30);
	paper.push(disc, disc2);
	marks += inColour(s, CAMP, () => {
		loop(s, disc, 1.4);
		loop(s, disc2, 1.4);
		loop(s, tent, 1.6);
		draw(s, [[12, 5], [12, 19]], 1);
		draw(s, [[10, 19], [12, 13], [14, 19]], 1);
		loop(s, caravan, 1.5);
		loop(s, ellipse(31, 18.5, 2.4, 2.4, 10), 1.1);
		draw(s, [[45, 15], [48, 16]], 1.1);
		loop(s, [[29, 10], [35, 10], [35, 14], [29, 14]], 0.8);
	});
	// The summit pillar: a triangle with a dot.
	const pillar: P[] = [[50, 20], [60, 3], [70, 20]];
	paper.push(pillar);
	loop(s, pillar, 1.4);
	dot(s, 60, 14, 1.6);
	return finish(s, '0 0 72 24', paper, marks);
}

write('components-file-north', side(NORTH));
write('components-file-south', side(SOUTH));
write('components-file-hills', hills());
write('components-file-symbols', symbols());
