// The puppet theatre for the Components "put your own markup inside a component" take: a fête, a marionette booth with its backdrop and painted front, and two felt string puppets, a crocodile and a police officer, each drawn at five pulls of its string.
import { PINK, YELLOW, arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const WOOD = '#c9a06a';
const SKY = '#bcd9ee';
const HILL = '#a9d08e';
const BELLY = '#d6e8b0';
const FELT = '#8a5636';
const SAUSAGE = '#d98c6a';
const DARK = '#2d2a24';

class Paint {
	s: Sheet;
	marks: string[] = [];
	constructor(seed: number) {
		this.s = sheet(seed);
	}
	part(poly: P[], colour: string, w = 1.4, hatched = false) {
		this.marks.push(`<path fill="${colour}" d="${wash(poly, this.s.seed++, 0.4, 0.5)}"/>`);
		this.ink(() => {
			loop(this.s, poly, w);
			if (hatched) shade(this.s, poly, -0.9, 2.6);
		});
	}
	ink(marks: () => void) {
		this.marks.push(onAccent(this.s, marks));
	}
	done(view: string, paper: P[][] = []): string {
		return finish(this.s, view, paper, this.marks.join(''));
	}
}

function capsule(pts: P[], r: number): P[] {
	const left: P[] = [];
	const right: P[] = [];
	pts.forEach((p, i) => {
		const a = pts[Math.max(0, i - 1)]!;
		const b = pts[Math.min(pts.length - 1, i + 1)]!;
		const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		const [dx, dy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
		left.push([p[0] - dy * r, p[1] + dx * r]);
		right.push([p[0] + dy * r, p[1] - dx * r]);
	});
	const cap = (c: P, toward: P): P[] => {
		const a0 = Math.atan2(toward[1] - c[1], toward[0] - c[0]);
		return Array.from({ length: 5 }, (_, k) => {
			const a = a0 - (Math.PI * (k + 1)) / 6;
			return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r] as P;
		});
	};
	return [...left, ...cap(pts[pts.length - 1]!, left[left.length - 1]!), ...right.reverse(), ...cap(pts[0]!, right[right.length - 1]!)];
}

const turn = (pts: P[], c: P, deg: number): P[] => {
	const a = (deg * Math.PI) / 180;
	const [co, si] = [Math.cos(a), Math.sin(a)];
	return pts.map(([x, y]) => [c[0] + (x - c[0]) * co - (y - c[1]) * si, c[1] + (x - c[0]) * si + (y - c[1]) * co]);
};

// The scene is 240 x 250: grass from y 232; the booth from x 28 to 212, its header y 70 to 98, its window x 50 to 190 down to the boards at y 190.
const GRASS = 232;

function fete(): string {
	const p = new Paint(8101);
	const s = p.s;
	draw(s, [[0, GRASS], [240, GRASS + 0.5]], 1.6);
	for (const x of [6, 22, 216, 232, 120, 70, 170]) for (const [dx, dy] of [[-2, -5], [0, -7], [2, -4]]) draw(s, [[x, GRASS], [x + dx, GRASS + dy]], 0.8);
	shade(s, box(0, GRASS + 1.5, 240, 250), 0.6, 4.5);

	// Bunting across the top, sagging in two swags.
	const sag = (x: number) => 8 + Math.sin(((x % 120) / 120) * Math.PI) * 12;
	draw(s, Array.from({ length: 49 }, (_, i): P => [i * 5, sag(i * 5)]), 1);
	const flags = [RED, YELLOW, BLUE, GREEN, PINK];
	for (let i = 0; i < 16; i++) {
		const x = 6 + i * 15;
		if (x > 236) break;
		const y0 = sag(x);
		const y1 = sag(x + 9);
		const flag: P[] = [[x, y0], [x + 9, y1], [x + 4.5, Math.max(y0, y1) + 10]];
		p.part(flag, flags[i % flags.length]!, 1);
	}

	return p.done('0 0 240 250');
}

// The booth behind the puppets: the painted backdrop in the window, the boards and the striped skirt.
function back(): string {
	const p = new Paint(8201);
	const s = p.s;
	// The backdrop: a painted sky, hills and a cottage.
	p.part(box(48, 94, 192, 192), SKY, 1.2);
	const hills: P[] = [[48, 160], [80, 140], [112, 152], [150, 134], [192, 150], [192, 192], [48, 192]];
	p.part(hills, HILL, 1.1);
	p.part(ellipse(160, 120, 8, 8, 16), YELLOW, 1);
	p.ink(() => {
		for (let i = 0; i < 8; i++) {
			const a = (i * Math.PI) / 4;
			draw(s, [[160 + Math.cos(a) * 11, 120 + Math.sin(a) * 11], [160 + Math.cos(a) * 15, 120 + Math.sin(a) * 15]], 0.7);
		}
		loop(s, [[112, 152], [128, 152], [128, 140], [112, 140]], 0.9);
		draw(s, [[110, 141], [120, 132], [130, 141]], 0.9);
		draw(s, [[118, 152], [118, 146], [122, 146], [122, 152]], 0.7);
		for (const [x, y] of [[70, 172], [150, 176], [176, 164]] as P[]) draw(s, [[x - 3, y], [x, y - 3], [x + 3, y]], 0.6);
	});
	// The boards the puppets stand on.
	p.part([[46, 188], [194, 188], [194, 194], [46, 194]], WOOD, 1.2);
	// The striped canvas skirt under the stage.
	const skirt: P[] = [[30, 194], [210, 194], [212, GRASS], [28, GRASS]];
	p.part(skirt, CREAM, 1.5);
	for (let i = 0; i < 9; i++) {
		const x = 30 + i * 20;
		p.part([[x, 195], [x + 10, 195], [x + 10.2, GRASS - 1], [x + 0.2, GRASS - 1]], RED, 0.9);
	}
	return p.done('0 0 240 250');
}

// The painted front: header, side panels, curtains tied back and the footlights, with the window left open.
function front(): string {
	const p = new Paint(8301);
	const s = p.s;
	const header: P[] = [[26, 70], [214, 70], [214, 92]];
	for (let i = 7; i >= 0; i--) header.push(...arc(38 + i * 23.5, 92, 11.75, 6, 0, 180, 6));
	header.push([26, 92]);
	p.part([[28, 92], [50, 92], [50, 196], [28, 196]], RED, 1.5);
	p.part([[190, 92], [212, 92], [212, 196], [190, 196]], RED, 1.5);
	p.ink(() => {
		for (const x of [39, 201]) {
			for (const y of [118, 146, 174]) loop(s, [[x, y - 9], [x + 6, y], [x, y + 9], [x - 6, y]], 0.9);
		}
	});
	for (const [x, y] of [[39, 118], [39, 146], [39, 174], [201, 118], [201, 146], [201, 174]] as P[]) p.part([[x, y - 5], [x + 3.4, y], [x, y + 5], [x - 3.4, y]], YELLOW, 0.6);
	// Curtains tied back to each side of the window.
	p.part([[50, 94], [66, 94], [58, 136], [62, 188], [50, 188]], RED, 1.3);
	p.part([[190, 94], [174, 94], [182, 136], [178, 188], [190, 188]], RED, 1.3);
	p.ink(() => {
		draw(s, [[56, 104], [54, 134], [55, 186]], 0.7);
		draw(s, [[184, 104], [186, 134], [185, 186]], 0.7);
	});
	for (const [x, y] of [[57, 136], [183, 136]] as P[]) p.part(ellipse(x, y, 5, 3, 10), YELLOW, 1);
	p.part(header, RED, 1.6);
	p.part(ellipse(120, 80, 7, 7, 16), YELLOW, 1.1);
	p.ink(() => {
		const star: P[] = Array.from({ length: 10 }, (_, i): P => {
			const a = -Math.PI / 2 + (i * Math.PI) / 5;
			const r = i % 2 ? 2.4 : 5.2;
			return [120 + Math.cos(a) * r, 80 + Math.sin(a) * r];
		});
		loop(s, star, 0.8);
		for (const x of [60, 180]) loop(s, ellipse(x, 80, 9, 4, 14), 0.8);
	});
	for (const x of [28, 212]) p.part(ellipse(x, 68, 4, 4, 10), YELLOW, 1.1);
	// The front of the stage and its footlights.
	p.part([[26, 192], [214, 192], [214, 200], [26, 200]], WOOD, 1.4);
	for (let i = 0; i < 7; i++) {
		const x = 60 + i * 20;
		p.part([...arc(x, 192, 4, 4, 180, 360, 8), [x + 4, 193], [x - 4, 193]], YELLOW, 0.9);
	}
	return p.done('0 0 240 250');
}

// Each cell is 60 x 190, the boards at y 190, one row of cells every 200; the ring on the pulled string rises from y 62 to y 28.
const ringY = (k: number) => 62 - k * 8.5;
const ring = (p: Paint, x: number, k: number) => {
	const y = ringY(k);
	p.part(ellipse(x, y, 5.5, 5.5, 16), WOOD, 1.3);
	p.marks.push(`<path class="p" d="${ellipse(x, y, 2.6, 2.6, 12).map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(2)} ${b.toFixed(2)}`).join('')}Z"/>`);
	p.ink(() => loop(p.s, ellipse(x, y, 2.6, 2.6, 12), 0.8));
};
// Strings are in the page's own ink, so they show against the dark sky too.
const strung = (p: Paint, a: P, b: P) => draw(p.s, [a, b], 0.6);

// The crocodile, upright on its tail and facing right; its string lifts the top jaw.
function crocodile(p: Paint, k: number) {
	const s = p.s;
	const hinge: P = [24, 120];
	const open = -k * 8.5;
	const upper = turn([[16, 110], [24, 104], [36, 105], [54, 112], [59, 117], [58, 120], [24, 121]], hinge, open);
	const tip = turn([[54, 113]], hinge, open)[0]!;
	const eye = turn([[30, 104]], hinge, open)[0]!;
	strung(p, [27, 104], [27, 0]);
	strung(p, [20, 136], [20, 0]);
	strung(p, tip, [46, ringY(k)]);
	ring(p, 46, k);

	p.part(capsule([[22, 172], [12, 184], [2, 187]], 5), GREEN, 1.3);
	for (const x of [23, 35]) {
		p.part(capsule([[x, 168], [x - 1, 184]], 5), GREEN, 1.2);
		p.part(ellipse(x + 2, 186.5, 7, 3, 12), GREEN, 1.1);
	}
	const body = ellipse(29, 150, 15, 26, 28);
	p.part(body, GREEN, 1.5);
	p.part(ellipse(32, 153, 8, 18, 20), BELLY, 1);
	p.ink(() => {
		for (let y = 140; y < 170; y += 6) draw(s, [[26, y], [38, y]], 0.6);
		for (let i = 0; i < 6; i++) draw(s, [[16 + i * 0.3, 136 + i * 6], [16.5 + i * 0.3, 138 + i * 6]], 0.5);
	});
	p.part(capsule([[39, 140], [47, 147]], 3.4), GREEN, 1.1);

	// The open mouth, behind the jaws.
	if (k > 0) p.part([hinge, tip, [56, 123]], RED, 0.9);
	const lower: P[] = [[20, 120], [24, 120], [57, 123], [58, 127], [52, 130], [26, 131], [18, 127]];
	p.part(lower, GREEN, 1.3);
	p.ink(() => {
		for (let x = 30; x < 56; x += 5) draw(s, [[x, 123.5], [x + 1.5, 121], [x + 3, 123.8]], 0.6);
	});
	p.part(ellipse(22, 116, 10, 10, 20), GREEN, 1.4);
	p.part(upper, GREEN, 1.3);
	const along = (t: number): P => turn([[26 + t * 30, 121 - t * 2]], hinge, open)[0]!;
	p.ink(() => {
		for (let t = 0.15; t < 0.95; t += 0.17) {
			const [x, y] = along(t);
			const [x2, y2] = along(t + 0.06);
			draw(s, [[x, y], [(x + x2) / 2 + 0.6, y + 2.6], [x2, y2]], 0.6);
		}
		const n = turn([[55, 113.5]], hinge, open)[0]!;
		dot(s, n[0], n[1], 0.8);
	});
	p.part(ellipse(eye[0], eye[1], 4.2, 4.2, 12), CREAM, 1.1);
	p.ink(() => dot(p.s, eye[0] + 1, eye[1], 1.6));
}

// The police officer in a felt helmet, facing left; her string lifts the arm that holds the sausages.
function officer(p: Paint, k: number) {
	const s = p.s;
	const shoulder: P = [21, 131];
	const a = ((110 + k * 35) * Math.PI) / 180;
	const hand: P = [shoulder[0] + Math.cos(a) * 22, shoulder[1] + Math.sin(a) * 22];
	strung(p, [31, 84], [31, 0]);
	strung(p, [40, 129], [40, 0]);
	strung(p, hand, [12, ringY(k)]);
	ring(p, 12, k);

	for (const x of [25, 35]) {
		p.part(capsule([[x, 164], [x, 184]], 4.6), BLUE, 1.2);
		p.part(ellipse(x - 2, 186.5, 6.5, 3, 12), DARK, 1.1);
	}
	p.part(capsule([[39, 132], [44, 148], [43, 160]], 3.8), BLUE, 1.2);
	p.part(ellipse(43, 162, 3.6, 3.4, 10), FELT, 1);
	const tunic: P[] = [[18, 127], [42, 127], [44, 168], [16, 168]];
	p.part(tunic, BLUE, 1.5);
	p.ink(() => {
		for (const y of [136, 146, 156]) dot(s, 30, y, 1.2);
		draw(s, [[16.5, 160], [43.5, 160]], 1);
		draw(s, [[24, 127], [30, 133], [36, 127]], 0.8);
	});
	p.part(ellipse(31, 112, 10, 11, 22), FELT, 1.4);
	p.ink(() => {
		draw(s, arc(30, 116, 4, 2.6, 20, 160, 8), 0.9);
	});
	for (const x of [27, 35]) {
		p.part(ellipse(x, 110, 2.6, 2.6, 10), CREAM, 0.8);
		p.ink(() => dot(s, x - 0.6, 110.3, 1.1));
	}
	for (const x of [24.5, 37.5]) p.part(ellipse(x, 115, 2.2, 1.5, 8), PINK, 0.4);
	// The tall helmet with its badge and the knob on top.
	const helmet: P[] = [...arc(31, 102, 12, 20, 180, 360, 16), [44, 103], [18, 103]];
	p.part(helmet, BLUE, 1.5);
	p.part([[17, 101], [45, 101], [45, 105], [17, 105]], BLUE, 1.2);
	p.part(ellipse(31, 81.5, 2.6, 2, 8), BLUE, 1);
	const badge: P[] = Array.from({ length: 12 }, (_, i): P => {
		const r = i % 2 ? 2.2 : 3.8;
		const t = -Math.PI / 2 + (i * Math.PI) / 6;
		return [31 + Math.cos(t) * r, 93 + Math.sin(t) * r];
	});
	p.part(badge, YELLOW, 0.8);

	// The raised arm and the string of sausages hanging from her hand.
	let link = hand;
	for (let i = 0; i < 4; i++) {
		const next: P = [link[0] - 0.8, link[1] + 8.4];
		p.part(ellipse((link[0] + next[0]) / 2, (link[1] + next[1]) / 2 + 1, 2.8, 4.6, 12), SAUSAGE, 0.9);
		link = next;
	}
	p.part(capsule([shoulder, hand], 4), BLUE, 1.2);
	p.part(ellipse(hand[0], hand[1], 3.6, 3.4, 10), FELT, 1);
}

function puppets(): string {
	const p = new Paint(8401);
	const sheetOf: string[] = [];
	for (const [row, who] of [[0, crocodile], [1, officer]] as const)
		for (let k = 0; k <= 4; k++) {
			const cell = new Paint(8401 + row * 50 + k);
			who(cell, k);
			sheetOf.push(`<g transform="translate(${k * 60} ${row * 200})"><path class="i" d="${cell.s.ink}"/>${cell.marks.join('')}</g>`);
		}
	p.marks.push(...sheetOf);
	return p.done('0 0 300 390');
}

// The speech bubble, 44 x 26, its tail at the bottom left.
function bubble(): string {
	const p = new Paint(8501);
	p.part([...arc(23, 11, 20, 10, -160, 160, 24), [8, 18], [3, 25], [6, 17]], CREAM, 1.3);
	return p.done('0 0 44 26');
}

write('cp-theatre-fete', fete());
write('cp-theatre-back', back());
write('cp-theatre-front', front());
write('cp-theatre-puppets', puppets());
write('cp-theatre-bubble', bubble());
