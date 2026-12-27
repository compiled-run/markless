// The fireworks for the Components "let a component tell you what happened" take: a hillside at night above a town, a family on a blanket, a bucket of sand holding rockets with blue touch paper, a portfire stuck in the grass, and the sky's bursts (gold willow, red peony, green chrysanthemum, silver palm).
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, box, finish, onAccent } from './computed-chain-kit.ts';

export const COLOURS = { gold: '#f2c14e', red: '#e98a78', green: '#93c98a', silver: '#d6dbe2' } as const;
type Colour = keyof typeof COLOURS;
const ORDER: Colour[] = ['gold', 'red', 'green', 'silver'];

const SCARF = '#86c7bb';
const MUM = '#c08a5b';
const DAD = '#6e4a33';
const CHILD = '#a06c45';
const BLANKET = '#f0a7a0';
const EARS = '#f7a8c4';
const SPARK = '#ffb347';

// Small fills laid flat under the ink.
const tint = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly, true)}"/>`);
const shift = (pts: P[], dx: number, dy: number): P[] => pts.map(([x, y]): P => [x + dx, y + dy]);

// The scene is 400 x 280: the town on the far line at y 196, the hill's edge in front, the blanket at the left and the bucket's place at x 220 to 360.
const FAR = 196;

// Joins finished drawings of one size into one, later ones over earlier ones.
export const layers = (view: string, ...drawings: string[]) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${drawings.map((d) => `<g>${d.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>`).join('')}</svg>`;

// A house on the far line: walls, a gabled roof, a chimney and lit windows.
function house(s: Sheet, paper: P[][], x: number, w: number, h: number, lit: P[]) {
	const roof: P[] = [[x - 2, FAR - h], [x + w / 2, FAR - h - w * 0.32], [x + w + 2, FAR - h]];
	const wall = box(x, FAR - h, x + w, FAR);
	paper.push(wall, roof);
	loop(s, wall, 1);
	loop(s, roof, 1.1);
	shade(s, roof, 0.7, 2.4);
	draw(s, [[x + w * 0.72, FAR - h - w * 0.16], [x + w * 0.72, FAR - h - w * 0.36], [x + w * 0.82, FAR - h - w * 0.36], [x + w * 0.82, FAR - h - w * 0.08]], 0.9);
	for (const [dx, dy] of lit) {
		const pane = box(x + dx, FAR - h + dy, x + dx + 3.6, FAR - h + dy + 4);
		paper.push(pane);
		tint(s, pane, YELLOW);
	}
}

function sky(): string {
	const s = sheet(8101);
	const paper: P[][] = [];
	const accents: string[] = [];

	// Stars, kept out of the patch of sky where the shells burst.
	const stars: P[] = [[18, 16], [44, 70], [98, 22], [132, 58], [160, 14], [190, 88], [212, 34], [380, 18], [388, 64], [384, 130], [150, 120], [26, 128], [110, 92]];
	for (const [x, y] of stars) {
		draw(s, [[x - 2.5, y], [x + 2.5, y]], 0.8);
		draw(s, [[x, y - 2.5], [x, y + 2.5]], 0.8);
	}
	for (const [x, y] of [[70, 108], [176, 52], [360, 150], [6, 96]] as P[]) dot(s, x, y, 0.9);

	// A thin moon low on the left.
	const moon: P[] = [...arc(64, 40, 12, 12, 70, 290, 16), ...arc(70, 38, 9, 11, 250, 110, 12)];
	dab(s, moon, YELLOW);
	accents.push(onAccent(s, () => loop(s, moon, 1.2)));

	// The town below the hill: a row of houses and the church with its spire.
	draw(s, [[0, FAR], [400, FAR]], 1);
	const houses: [number, number, number, P[]][] = [[4, 20, 12, [[4, 4]]], [28, 16, 9, [[6, 3]]], [48, 22, 14, [[4, 4], [14, 4]]], [154, 18, 10, [[7, 3]]], [176, 24, 13, [[5, 4], [15, 4]]], [200, 18, 10, []], [222, 20, 12, [[8, 4]]], [246, 16, 9, []], [266, 24, 14, [[4, 5], [15, 5]]], [294, 18, 10, [[6, 3]]], [316, 22, 13, [[12, 4]]], [342, 18, 9, [[5, 3]]], [364, 24, 12, [[4, 4], [15, 4]]]];
	for (const [x, w, h, lit] of houses) house(s, paper, x, w, h, lit);
	const church: P[] = [[96, FAR], [96, 176], [116, 168], [136, 176], [136, FAR]];
	const tower: P[] = [[136, FAR], [136, 166], [148, 166], [148, FAR]];
	const spire: P[] = [[134, 166], [142, 130], [150, 166]];
	for (const part of [church, tower, spire]) {
		paper.push(part);
		loop(s, part, 1.1);
	}
	shade(s, spire, 0.7, 2.2);
	draw(s, [[142, 130], [142, 124]], 0.8);
	draw(s, [[139.5, 126.5], [144.5, 126.5]], 0.8);
	const rose = ellipse(116, 180, 3.4, 3.4, 12);
	paper.push(rose);
	tint(s, rose, YELLOW);
	accents.push(onAccent(s, () => loop(s, rose, 0.8)));

	// The hill's edge, then the grass running down toward you, kept off the blanket, the family and the bucket.
	const hill: P[] = [[0, 214], [60, 206], [140, 203], [220, 207], [300, 213], [400, 218]];
	paper.push([...hill, [400, 280], [0, 280]]);
	draw(s, hill, 1.7);
	for (const [x, y] of [[8, 226], [30, 236], [196, 236], [208, 262], [214, 226], [362, 236], [392, 252], [376, 274], [186, 276], [160, 232]] as P[])
		for (const [dx, dy] of [[-2, -5], [0, -7], [2.5, -4]] as P[]) draw(s, [[x, y], [x + dx, y + dy]], 0.7);

	return finish(s, '0 0 400 280', paper, accents.join(''));
}

// The blanket, laid flat in front of the mother; its own layer so its lines stay under her.
function blanket(): string {
	const s = sheet(8201);
	const cloth: P[] = [[14, 246], [140, 240], [154, 272], [6, 276]];
	tint(s, cloth, BLANKET);
	const marks = onAccent(s, () => {
		loop(s, cloth, 1.4);
		for (const t of [0.3, 0.7]) {
			draw(s, [[14 + 126 * t, 246 - 6 * t], [6 + 148 * t, 276 - 4 * t]], 0.7);
			draw(s, [[10 + 4 * t, 246 + 30 * t], [147 + 7 * t, 240 + 32 * t]], 0.7);
		}
	});
	return finish(s, '0 0 400 280', [cloth], marks);
}

function family(): string {
	const s = sheet(8211);
	const paper: P[][] = [];
	const accents: string[] = [];
	mother(s, paper, accents, 64);
	father(s, paper, accents, 176);
	return finish(s, '0 0 400 280', paper, accents.join(''));
}

const hillside = () => layers('0 0 400 280', sky(), blanket(), family());

// The mother sits on the blanket, knees up, in a headscarf, looking up at the sky.
function mother(s: Sheet, paper: P[][], accents: string[], cx: number) {
	const coat: P[] = [[cx - 22, 254], [cx - 20, 222], [cx - 12, 206], [cx + 12, 206], [cx + 20, 222], [cx + 22, 254]];
	const knees: P[] = [[cx - 26, 258], [cx - 22, 244], [cx - 8, 238], [cx, 246], [cx + 8, 238], [cx + 22, 244], [cx + 26, 258]];
	const face = ellipse(cx, 190, 8.5, 10.5, 24);
	const scarf: P[] = [[cx - 16, 212], [cx - 14, 186], [cx - 8, 175], [cx, 172], [cx + 8, 175], [cx + 14, 186], [cx + 16, 212], [cx + 8, 216], [cx - 8, 216]];
	for (const part of [coat, knees, scarf]) paper.push(part);
	tint(s, scarf, SCARF);
	accents.push(onAccent(s, () => {
		loop(s, scarf, 1.4);
		draw(s, [[cx - 10, 210], [cx, 204], [cx + 10, 210]], 0.8);
	}));
	tint(s, face, MUM);
	accents.push(onAccent(s, () => {
		loop(s, face, 1.2);
		for (const side of [-1, 1]) dot(s, cx + side * 3.5, 185.5, 1.1);
		loop(s, ellipse(cx, 195, 2, 2.6, 10), 0.9);
	}));
	loop(s, coat, 1.5);
	shade(s, [[cx + 6, 208], [cx + 20, 224], [cx + 22, 252], [cx + 8, 252]], -0.9, 3);
	loop(s, knees, 1.4);
	// Her hands clasped round her knees.
	for (const x of [cx - 6, cx + 6]) {
		const hand = ellipse(x, 241, 4, 3.2, 12);
		tint(s, hand, MUM);
		accents.push(onAccent(s, () => loop(s, hand, 1)));
	}
	for (const side of [-1, 1]) draw(s, [[cx + side * 18, 222], [cx + side * 16, 236], [cx + side * 9, 241]], 1.2);
}

// The father stands at the blanket's edge, holding the toddler on his shoulders; the toddler wears ear defenders and points up.
function father(s: Sheet, paper: P[][], accents: string[], cx: number) {
	const legs: P[] = [[cx - 13, 268], [cx - 12, 226], [cx + 12, 226], [cx + 13, 268], [cx + 3, 268], [cx, 236], [cx - 3, 268]];
	const coat: P[] = [[cx - 17, 230], [cx - 19, 176], [cx - 10, 166], [cx + 10, 166], [cx + 19, 176], [cx + 17, 230]];
	paper.push(legs, coat);
	loop(s, legs, 1.4);
	for (const x of [cx - 8, cx + 8]) loop(s, roundRect(x - 7, 266, x + 7, 271, 2), 1.2);
	loop(s, coat, 1.6);
	shade(s, [[cx + 5, 168], [cx + 18, 178], [cx + 16, 228], [cx + 5, 228]], -0.9, 2.8);
	draw(s, [[cx, 168], [cx, 228]], 0.8);
	for (const y of [184, 198, 212]) dot(s, cx + 2.5, y, 1);

	// His head under the child's legs, with a short beard.
	const face = ellipse(cx, 152, 9, 11, 24);
	tint(s, face, DAD);
	accents.push(onAccent(s, () => {
		loop(s, face, 1.3);
		for (const side of [-1, 1]) dot(s, cx + side * 3.5, 148, 1.1);
		draw(s, arc(cx, 158, 4, 2.5, 20, 160, 6), 0.9);
		draw(s, arc(cx, 152, 9, 11, 10, 170, 12), 1);
		shade(s, arc(cx, 152, 9, 11, 15, 165, 10).concat(arc(cx, 156, 5, 3, 160, 20, 6)), 1.2, 1.7);
		draw(s, arc(cx, 147, 9.4, 10, 195, 345, 10), 1.5);
	}));

	// The toddler: legs down each side of his neck, held at the shins; arms up, one pointing.
	const body: P[] = [[cx - 9, 140], [cx - 10, 124], [cx - 6, 116], [cx + 6, 116], [cx + 10, 124], [cx + 9, 140]];
	paper.push(body);
	for (const side of [-1, 1]) {
		const leg: P[] = [[cx + side * 6, 138], [cx + side * 15, 150], [cx + side * 15, 168], [cx + side * 9, 168], [cx + side * 8, 154], [cx + side * 2, 142]];
		paper.push(leg);
		loop(s, leg, 1.2);
		const hand = ellipse(cx + side * 17, 166, 3.6, 3.6, 12);
		tint(s, hand, DAD);
		accents.push(onAccent(s, () => loop(s, hand, 1)));
		draw(s, [[cx + side * 19, 180], [cx + side * 21, 172], [cx + side * 18, 167]], 1.3);
	}
	loop(s, body, 1.4);
	const cheek = ellipse(cx, 108, 7.5, 8, 22);
	tint(s, cheek, CHILD);
	accents.push(onAccent(s, () => {
		loop(s, cheek, 1.2);
		for (const side of [-1, 1]) dot(s, cx + side * 2.8, 104.5, 1);
		loop(s, ellipse(cx, 112, 1.6, 2, 8), 0.8);
		for (const i of [-1, 0, 1]) draw(s, [[cx + i * 3, 100.5], [cx + i * 3.5 + 1, 96]], 0.8);
	}));
	for (const side of [-1, 1]) {
		const cup = roundRect(cx + side * 9 - 3, 103, cx + side * 9 + 3, 113, 2.5);
		tint(s, cup, EARS);
		accents.push(onAccent(s, () => loop(s, cup, 1)));
	}
	draw(s, arc(cx, 106, 9, 10, 195, 345, 10), 1.3);
	for (const hand of [ellipse(cx - 15, 98, 3.2, 3.2, 10), ellipse(cx + 16, 92, 3.2, 3.2, 10)]) {
		tint(s, hand, CHILD);
		accents.push(onAccent(s, () => loop(s, hand, 0.9)));
	}
	draw(s, [[cx - 8, 120], [cx - 13, 110], [cx - 15, 101]], 1.3);
	draw(s, [[cx + 8, 120], [cx + 13, 104], [cx + 16, 95]], 1.3);
	draw(s, [[cx + 17, 89], [cx + 19, 84]], 1);
}

// The bucket's front, 140 x 64, drawn over the rocket sticks: a galvanised pail of sand with a wire handle.
function bucket(): string {
	const s = sheet(8401);
	const front: P[] = [[6, 14], [134, 14], [124, 62], [16, 62]];
	const sand: P[] = [[10, 10], [130, 10], [134, 14], [6, 14]];
	loop(s, ellipse(70, 13, 64, 5, 36), 1.6);
	tint(s, ellipse(70, 12.5, 62, 4, 30), '#e9cf96');
	for (const x of [24, 46, 70, 96, 116]) dot(s, x, 12.6, 0.6);
	loop(s, front, 1.7);
	draw(s, [[9, 22], [131, 22]], 0.9);
	draw(s, [[14, 52], [126, 52]], 0.9);
	for (const x of [20, 120]) loop(s, ellipse(x, 18, 2.4, 2.4, 10), 0.9);
	shade(s, [[100, 23], [130, 23], [125, 51], [104, 51]], -0.9, 2.6);
	draw(s, [[18, 18], [8, 30], [6, 40]], 0.9);
	return finish(s, '0 0 140 64', [front, sand]);
}

// One rocket, 34 x 130: nose cone, the wrapped tube, the blue touch paper twisted at its foot, and the stick down into the sand. `lit` adds the burning paper and the flame and sparks under it.
function rocket(colour: Colour, lit: boolean, s: Sheet, ox: number, oy: number, paper: P[][], accents: string[]) {
	const at = (pts: P[]) => shift(pts, ox, oy);
	const cone = at([[11, 18], [17, 4], [23, 18]]);
	const tube = at(roundRect(11, 18, 23, 58, 1.5));
	const band = at(box(11, 40, 23, 46));
	const stick = at(box(25, 30, 28, 130));
	paper.push(cone, tube, stick);
	tint(s, tube, COLOURS[colour]);
	tint(s, cone, COLOURS[colour]);
	accents.push(onAccent(s, () => {
		loop(s, cone, 1.3);
		loop(s, tube, 1.4);
		loop(s, band, 0.8);
		shade(s, at([[19, 20], [23, 20], [23, 56], [19, 56]]), -0.9, 1.7);
	}));
	loop(s, stick, 1);
	for (const y of [34, 52]) draw(s, at([[22, y], [29, y + 1]]), 1.1);

	// The touch paper: a blue twist hanging from the foot of the tube.
	const paperTwist = at([[13, 58], [21, 58], [19, 64], [18, 70], [15, 72], [16, 64]]);
	tint(s, paperTwist, lit ? SPARK : BLUE);
	accents.push(onAccent(s, () => {
		loop(s, paperTwist, 1.1);
		draw(s, at([[14, 61], [20, 63]]), 0.6);
		draw(s, at([[15, 66], [19, 67]]), 0.6);
	}));
	if (!lit) return;
	const flame = at([[12, 72], [17, 66], [22, 72], [21, 84], [17, 96], [13, 84]]);
	const core = at([[15, 72], [17, 69], [19, 72], [18.5, 80], [17, 86], [15.5, 80]]);
	tint(s, flame, SPARK);
	tint(s, core, YELLOW);
	accents.push(onAccent(s, () => {
		loop(s, flame, 1.1);
		draw(s, core, 0.7);
	}));
	for (const [dx, dy, len] of [[-9, 80, 4], [10, 82, 4], [-6, 92, 3], [8, 94, 3], [0, 102, 3]] as const) {
		const x = ox + 17 + dx;
		const y = oy + dy;
		draw(s, [[x, y], [x + Math.sign(dx || 1) * len * 0.6, y + len]], 0.8);
	}
}

function rockets(): string {
	const s = sheet(8501);
	const paper: P[][] = [];
	const accents: string[] = [];
	ORDER.forEach((colour, i) => {
		rocket(colour, false, s, i * 34, 0, paper, accents);
		rocket(colour, true, s, i * 34, 130, paper, accents);
	});
	return finish(s, '0 0 136 260', paper, accents.join(''));
}

// The portfire, 30 x 86: a long red paper tube pushed into the grass, its tip burning with a spray of sparks.
function portfire(): string {
	const s = sheet(8601);
	const paper: P[][] = [];
	const accents: string[] = [];
	const tube = roundRect(11, 16, 19, 84, 2);
	paper.push(tube);
	tint(s, tube, '#e98a78');
	accents.push(onAccent(s, () => {
		loop(s, tube, 1.4);
		for (const y of [32, 48, 64]) draw(s, [[11, y], [19, y + 4]], 0.7);
		shade(s, [[16, 18], [19, 18], [19, 82], [16, 82]], -0.9, 1.6);
	}));
	const glow: P[] = [[8, 16], [10, 8], [13, 11], [15, 2], [17, 11], [20, 8], [22, 16]];
	const core: P[] = [[11, 16], [13, 12], [15, 8], [17, 12], [19, 16]];
	paper.push(glow);
	tint(s, glow, SPARK);
	tint(s, core, YELLOW);
	accents.push(onAccent(s, () => {
		loop(s, glow, 1.1);
		draw(s, core, 0.8);
	}));
	for (const [x, y, dx, dy] of [[5, 8, -4, -3], [25, 7, 4, -3], [15, -2, 0, -4], [3, 15, -4, 0], [27, 14, 4, 0], [8, 1, -2, -3], [22, 0, 2, -3]] as const) draw(s, [[x, y], [x + dx, y + dy]], 0.9);
	for (const [dx, dy] of [[-3, -1], [0, -3], [3, -1]] as P[]) draw(s, [[15, 84], [15 + dx * 2, 84 + dy]], 0.7);
	return finish(s, '0 -6 30 92', paper, accents.join(''));
}

// A coloured trail laid under the ink, as thick as a star's track.
const streak = (s: Sheet, pts: P[], colour: string, w: number) =>
	void (s.wash += `<path fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity=".85" d="${pathOf(pts)}"/>`);

// One burst, 160 x 160 around its centre, drawn as the real shell: a willow's long drooping gold trails, a peony's round ball of stars, a chrysanthemum's stars on trails, a palm's few thick fronds.
function burst(colour: Colour, s: Sheet, ox: number): string {
	const c: P = [ox + 80, 66];
	const fill = COLOURS[colour];
	const star = (x: number, y: number, r: number) => {
		const pts = ellipse(x, y, r, r, 8);
		tint(s, pts, fill);
		return onAccent(s, () => loop(s, pts, 0.7));
	};
	let marks = '';
	if (colour === 'gold') {
		for (let i = 0; i < 22; i++) {
			const a = Math.PI + (i / 21) * Math.PI;
			const reach = 30 + (i % 3) * 5;
			const fall = 40 + ((i * 7) % 5) * 9;
			const trail: P[] = Array.from({ length: 14 }, (_, k): P => {
				const t = k / 13;
				const out = Math.min(1, t * 1.8);
				return [c[0] + Math.cos(a) * reach * out * (1 + t * 0.25), c[1] + Math.sin(a) * reach * out + Math.max(0, t - 0.4) ** 1.6 * fall * 2.4];
			});
			streak(s, trail, fill, 1.9);
			const [x, y] = trail[13]!;
			marks += star(x, y, 1.6);
		}
	}
	if (colour === 'red') {
		for (const [ring, count, r] of [[54, 18, 3.6], [38, 13, 3.2], [22, 8, 2.8], [0, 1, 2.8]] as const)
			for (let i = 0; i < count; i++) {
				const a = (i / count) * Math.PI * 2 + ring * 0.01;
				marks += star(c[0] + Math.cos(a) * ring, c[1] + Math.sin(a) * ring, r);
			}
	}
	if (colour === 'green') {
		for (let i = 0; i < 22; i++) {
			const a = (i / 22) * Math.PI * 2;
			const end: P = [c[0] + Math.cos(a) * 56, c[1] + Math.sin(a) * 56 + 3];
			streak(s, [[c[0] + Math.cos(a) * 8, c[1] + Math.sin(a) * 8], [c[0] + Math.cos(a) * 30, c[1] + Math.sin(a) * 30 + 0.5], end], fill, 1.6);
			marks += star(end[0], end[1], 2.8);
		}
	}
	if (colour === 'silver') {
		for (let i = 0; i < 7; i++) {
			const a = -Math.PI / 2 + ((i - 3) / 7) * Math.PI * 1.7;
			const frond: P[] = Array.from({ length: 10 }, (_, k): P => {
				const t = k / 9;
				return [c[0] + Math.cos(a) * 58 * t, c[1] + Math.sin(a) * 58 * t + t * t * 30];
			});
			streak(s, frond, fill, 4.2);
			marks += onAccent(s, () => draw(s, frond.map(([x, y]): P => [x + 2, y + 1.2]), 0.6));
			const [x, y] = frond[9]!;
			marks += star(x, y, 3.2);
		}
		streak(s, [[c[0], c[1] + 6], [c[0], c[1] + 64]], fill, 3);
	}
	return marks;
}

function bursts(): string {
	const s = sheet(8701);
	const marks = ORDER.map((colour, i) => burst(colour, s, i * 160)).join('');
	return finish(s, '0 0 640 160', [], marks);
}

// The family's speech bubble, 120 x 46, its tail pointing down from left of centre.
function bubble(): string {
	const s = sheet(8801);
	const shape: P[] = [...arc(60, 20, 56, 17, -90, 98, 26), [50, 37], [42, 45], [41, 36.5], ...arc(60, 20, 56, 17, 112, 270, 14)];
	loop(s, shape, 1.4);
	return finish(s, '0 0 120 46', [shape]).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

write('cp-fireworks-hillside', hillside());
write('cp-fireworks-bucket', bucket());
write('cp-fireworks-rockets', rockets());
write('cp-fireworks-portfire', portfire());
write('cp-fireworks-bursts', bursts());
write('cp-fireworks-bubble', bubble());
