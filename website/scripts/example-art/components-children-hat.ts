// The magician's hat for the Components "put your own markup inside a component" take: a small stage, a velvet table, a magician holding her wand, three top hats upside down, and what can come out of one.
import { PINK, YELLOW, arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const WHITE = '#f6f1e6';
const VELVET = '#b9a3d9';
const TEAL = '#86c9bd';
const SKIN = '#a56c48';
const ORANGE = '#f4a259';
const GREY = '#c3c6cc';
const DARK = '#2d2a24';
const HAT = '#57524c';

/** Parts stacked in the order they are added: each is its wash, then its dark outline. */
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
	/** Light strokes, for a shine on something black. */
	chalk(marks: () => void) {
		const [ink, hatch] = [this.s.ink.length, this.s.hatch.length];
		marks();
		this.marks.push(`<path fill="#ebe2cc" opacity=".8" d="${this.s.ink.slice(ink)}"/>`);
		this.s.ink = this.s.ink.slice(0, ink);
		this.s.hatch = this.s.hatch.slice(0, hatch);
	}
	done(view: string, paper: P[][] = [], dark: P[][] = []): string {
		return finish(this.s, view, paper, this.marks.join(''), dark);
	}
}

/** An outline in the page's own ink, so a black thing still shows on a dark page. */
function edge(p: Paint, poly: P[]) {
	const from = p.s.ink.length;
	loop(p.s, poly, 0.7);
	p.marks.push(`<path class="i" d="${p.s.ink.slice(from)}"/>`);
	p.s.ink = p.s.ink.slice(0, from);
}

/** A limb as one closed outline round the polyline, r wide each side, with round ends. */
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
	const end = pts[pts.length - 1]!;
	const start = pts[0]!;
	return [...left, ...cap(end, left[left.length - 1]!), ...right.reverse(), ...cap(start, right[right.length - 1]!)];
}

// The stage is 240 x 230: boards from y 214, the table top at y 162 from x 56 to 238.
const FLOOR = 214;
const TABLE = 162;

function stage(): string {
	const p = new Paint(7101);
	const s = p.s;
	// Boards.
	draw(s, [[0, FLOOR], [240, FLOOR + 0.5]], 1.7);
	for (const y of [221, 227]) draw(s, [[0, y], [240, y + 0.4]], 0.7);
	for (const [x, y] of [[40, 214], [120, 221], [190, 214], [222, 221], [70, 227], [160, 227]] as P[]) draw(s, [[x, y], [x + 1, y + 6]], 0.7);
	shade(s, box(0, FLOOR + 1, 240, 230), 0.5, 5);

	// The curtain: a scalloped pelmet along the top, a drape tied back each side.
	const pelmet: P[] = [[0, 0], [240, 0], [240, 13]];
	for (let i = 5; i >= 0; i--) pelmet.push(...arc(i * 40 + 20, 11, 20, 7, 0, 180, 8));
	pelmet.push([0, 13]);
	const left: P[] = [[0, 8], [18, 8], [15, 50], [8, 84], [12, 120], [7, FLOOR], [0, FLOOR]];
	const right: P[] = [[240, 8], [222, 8], [225, 50], [232, 84], [228, 120], [233, FLOOR], [240, FLOOR]];
	for (const drape of [left, right]) p.part(drape, RED, 1.5);
	p.ink(() => {
		for (const x of [5, 11]) draw(s, [[x, 12], [x - 1, 50], [x - 0.5, 84]], 0.8);
		for (const x of [235, 229]) draw(s, [[x, 12], [x + 1, 50], [x + 0.5, 84]], 0.8);
	});
	for (const [x, y] of [[9, 84], [231, 84]] as P[]) p.part(ellipse(x, y, 6, 3.5, 12), YELLOW, 1.2);
	p.part(pelmet, RED, 1.6);
	p.ink(() => {
		for (let i = 0; i < 5; i++) draw(s, [[i * 40 + 40, 3], [i * 40 + 40, 15]], 0.8);
		for (let i = 0; i < 6; i++) dot(s, i * 40 + 20, 21, 1.4);
	});

	// The table under its velvet cloth, fringed at the hem, on two turned legs.
	for (const x of [66, 226]) p.part([[x - 2.5, 206], [x + 2.5, 206], [x + 2, FLOOR], [x - 2, FLOOR]], VELVET, 1);
	const top: P[] = [[55, TABLE - 3], [239, TABLE - 3], [239, TABLE + 3], [55, TABLE + 3]];
	const cloth: P[] = [[55, TABLE], [239, TABLE], [237, 200], [57, 200]];
	p.part(cloth, VELVET, 1.6);
	p.part(top, VELVET, 1.5);
	p.ink(() => {
		for (const x of [100, 148, 196]) draw(s, [[x, TABLE + 6], [x - 1, 198]], 0.8);
		shade(s, [[216, TABLE + 5], [237, TABLE + 5], [236, 199], [218, 199]], -0.9, 2.6);
		for (let x = 60; x < 237; x += 4.5) draw(s, [[x, 200], [x + 0.6, 206]], 0.8);
		draw(s, [[57, 200.5], [237, 200.5]], 1.2);
	});

	// The magician, drawn at 300-wide scale, set down on the left of the boards.
	const m = new Paint(7151);
	magician(m);
	p.marks.push(`<g transform="translate(-16.8 34) scale(.9)">${m.marks.join('')}</g>`);
	return p.done('0 0 240 230');
}

// The magician, feet on y 200 at x 52, her right hand raised holding the wand at (79, 97); the stage shrinks and moves her.
function magician(p: Paint) {
	const s = p.s;
	// Shoes and trousers.
	for (const x of [44, 61]) {
		const shoe = ellipse(x, 197.5, 8, 3.6, 14);
		p.part(shoe, DARK, 1.2);
		edge(p, shoe);
	}
	p.part([[39, 140], [51, 140], [50, 197], [40, 197]], WHITE, 1.4);
	p.part([[53, 140], [65, 140], [64, 197], [54, 197]], WHITE, 1.4);
	p.ink(() => {
		shade(s, [[39, 141], [51, 141], [50, 196], [40, 196]], -0.9, 1.8);
		shade(s, [[53, 141], [65, 141], [64, 196], [54, 196]], -0.9, 1.8);
	});

	// Her left arm, hand on her hip; the right reaching out with the wand.
	p.part(capsule([[37, 101], [24, 120], [36, 136]], 5), WHITE, 1.3);
	p.part(ellipse(37, 137, 5, 4.5, 12), SKIN, 1.2);
	p.part(capsule([[67, 101], [78, 113], [79, 99]], 5), WHITE, 1.3);

	// The shirt under a sequinned waistcoat.
	const shirt: P[] = [[36, 97], [68, 97], [67, 142], [37, 142]];
	p.part(shirt, WHITE, 1.4);
	const vestL: P[] = [[36, 98], [48, 100], [52, 126], [50, 146], [37, 143]];
	const vestR: P[] = [[68, 98], [56, 100], [52, 126], [54, 146], [67, 143]];
	for (const half of [vestL, vestR]) p.part(half, YELLOW, 1.4);
	p.ink(() => {
		for (const [x, y] of [[40, 108], [45, 116], [41, 124], [46, 132], [41, 139], [62, 108], [58, 117], [63, 124], [58, 132], [63, 139], [44, 104], [61, 103]] as P[])
			loop(s, ellipse(x, y, 1.3, 1.3, 8), 0.6);
		for (const y of [118, 128, 138]) dot(s, 52.5, y, 0.9);
	});

	// The hijab, draped over her shoulders, and her face inside it.
	const scarf: P[] = [...arc(52, 72, 16, 18, 180, 360, 18), [69, 80], [70, 96], [60, 103], [52, 104], [44, 103], [34, 96], [35, 80]];
	p.part(scarf, TEAL, 1.6);
	p.ink(() => {
		draw(s, [[40, 90], [46, 100], [52, 103]], 0.8);
		draw(s, [[66, 86], [62, 98]], 0.8);
	});
	p.part(ellipse(52, 74, 10, 12.5, 24), SKIN, 1.3);
	p.ink(() => {
		dot(s, 48, 72, 1.2);
		dot(s, 56, 72, 1.2);
		draw(s, arc(48, 68.5, 2.6, 1, 200, 340, 5), 0.8);
		draw(s, arc(56, 68.5, 2.6, 1, 200, 340, 5), 0.8);
		draw(s, [[52, 73], [51, 77], [53, 77.5]], 0.8);
		draw(s, arc(52, 79, 4, 2.4, 20, 160, 8), 1);
	});

	// Her right fist round the wand's handle.
	p.part(ellipse(79, 97, 5, 4.5, 12), SKIN, 1.2);
}

// One hat, 70 x 60: the back is the brim and the dark inside, the front is the crown and the near lip of the brim.
const BRIM: P = [35, 12];
function hats(): string {
	const p = new Paint(7201);
	const s = p.s;
	const outer = ellipse(BRIM[0], BRIM[1], 33, 8.5, 40);
	const inner = ellipse(BRIM[0], BRIM[1], 24, 5, 32);
	p.part(outer, HAT, 1.5);
	p.marks.push(`<path class="d" d="${inner.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')}Z"/>`);
	p.ink(() => loop(s, inner, 1.1));

	// The front, shifted one cell right.
	const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + 70, y]);
	const body: P[] = at([[11, 12], [59, 12], [55, 57], [15, 57]]);
	const lip: P[] = at([...arc(BRIM[0], BRIM[1], 33, 8.5, 0, 180, 20), ...arc(BRIM[0], BRIM[1], 24, 5, 180, 0, 16)]);
	const band: P[] = at([[12, 17], [58, 17], [57.4, 25], [12.6, 25]]);
	p.part(body, HAT, 1.6);
	p.ink(() => draw(s, at(arc(35, 55, 20, 3, 0, 180, 12)), 1));
	p.chalk(() => {
		draw(s, at([[17, 28], [18.5, 52]]), 1.1);
		draw(s, at([[21, 30], [22, 44]]), 0.7);
	});
	p.part(band, RED, 1.3);
	p.ink(() => draw(s, at([[46, 17.5], [44, 25]]), 0.8));
	p.part(lip, HAT, 1.5);
	p.chalk(() => draw(s, at(arc(BRIM[0], BRIM[1], 30, 7.4, 120, 160, 6)), 0.9));
	return p.done('0 0 140 60');
}

// What can come out: a rabbit, knotted scarves, a cross cat and a pigeon, each 70 x 80 rising from the brim at the bottom.
function tricks(): string {
	const p = new Paint(7301);
	const s = p.s;
	const shift = (k: number) => (pts: P[]): P[] => pts.map(([x, y]) => [x + k * 70, y]);

	// The rabbit, sitting up with her paws on the brim.
	let at = shift(0);
	p.part(at(ellipse(35, 70, 16, 18, 24)), CREAM, 1.5);
	for (const side of [-1, 1]) {
		const ear = at(capsule([[35 + side * 5, 28], [35 + side * 9, 14], [35 + side * 10, 2]], 4.5));
		p.part(ear, CREAM, 1.4);
		p.part(at(capsule([[35 + side * 5.5, 25], [35 + side * 9, 14], [35 + side * 9.8, 6]], 1.8)), PINK, 0.6);
	}
	p.part(at(ellipse(35, 40, 12, 11, 24)), CREAM, 1.5);
	p.ink(() => {
		dot(s, ...at([[30.5, 38]])[0]!, 1.5);
		dot(s, ...at([[39.5, 38]])[0]!, 1.5);
		draw(s, at([[35, 45], [33, 47.5]]), 0.8);
		draw(s, at([[35, 45], [37, 47.5]]), 0.8);
		for (const side of [-1, 1]) for (const dy of [-1.5, 1.5]) draw(s, at([[35 + side * 4, 44 + dy], [35 + side * 15, 43 + dy * 2.4]]), 0.5);
	});
	p.part(at(ellipse(35, 43.5, 2, 1.4, 8)), PINK, 0.7);
	for (const side of [-1, 1]) p.part(at(ellipse(35 + side * 9, 74, 5.5, 4, 12)), CREAM, 1.2);

	// A string of silk scarves knotted corner to corner, coming out in a stream.
	at = shift(1);
	const colours = [RED, YELLOW, BLUE, GREEN, PINK];
	colours.forEach((colour, i) => {
		const cx = 30 + i * 5 + Math.sin(i * 1.3) * 5;
		const cy = 72 - i * 15.5;
		const r = 11;
		const turn = 0.3 + i * 0.35;
		const silk: P[] = Array.from({ length: 4 }, (_, k): P => {
			const a = turn + (k * Math.PI) / 2;
			return [cx + Math.cos(a) * r * (k % 2 ? 0.8 : 1.15), cy + Math.sin(a) * r * (k % 2 ? 1.1 : 0.85)];
		});
		p.part(at(silk), colour, 1.2);
		p.ink(() => draw(s, at([[cx - 3, cy - 2], [cx + 2, cy + 3]]), 0.6));
		if (i) p.part(at(ellipse(cx - 2, cy + 8, 2.4, 2, 8)), colour, 1);
	});

	// The cat, ears flat and claws on the brim, not pleased.
	at = shift(2);
	p.part(at(ellipse(35, 72, 17, 14, 24)), ORANGE, 1.5);
	for (const side of [-1, 1]) p.part(at([[35 + side * 6, 34], [35 + side * 19, 33], [35 + side * 12, 42]]), ORANGE, 1.3);
	const face = at(ellipse(35, 45, 14, 12, 28));
	p.part(face, ORANGE, 1.5);
	p.ink(() => {
		for (const dx of [-4, 0, 4]) draw(s, at([[35 + dx, 34], [35 + dx * 1.2, 39]]), 0.8);
		for (const side of [-1, 1]) {
			draw(s, at([[35 + side * 9, 41], [35 + side * 3, 43.5]]), 1.3);
			draw(s, at([[35 + side * 8, 44.5], [35 + side * 3.5, 44.5]]), 0.9);
			for (const dy of [-1, 1.5]) draw(s, at([[35 + side * 5, 49 + dy], [35 + side * 18, 48 + dy * 2.5]]), 0.5);
		}
		draw(s, at([[30, 53], [35, 51], [40, 53]]), 1.1);
		for (const side of [-1, 1]) for (const dx of [-2, 0, 2]) draw(s, at([[35 + side * 10 + dx, 76], [35 + side * 10 + dx, 80]]), 0.7);
	});
	p.part(at(ellipse(35, 48, 2, 1.4, 8)), PINK, 0.7);
	for (const side of [-1, 1]) p.part(at(ellipse(35 + side * 10, 74, 6, 4, 12)), ORANGE, 1.2);

	// A grey pigeon with a green and pink sheen on its neck.
	at = shift(3);
	p.part(at(ellipse(35, 68, 20, 16, 28)), GREY, 1.5);
	p.ink(() => {
		draw(s, at(arc(40, 66, 14, 9, 200, 330, 10)), 0.9);
		for (const dy of [0, 4]) draw(s, at([[30, 70 + dy], [42, 68 + dy], [50, 72 + dy]]), 0.7);
	});
	p.part(at([[26, 56], [44, 56], [42, 46], [28, 46]]), GREEN, 1);
	p.part(at([[27, 57], [43, 57], [42, 51], [28, 51]]), PINK, 1);
	p.part(at(ellipse(35, 38, 10, 10, 22)), GREY, 1.5);
	p.part(at(ellipse(38, 36, 3, 3, 10)), ORANGE, 0.9);
	p.ink(() => dot(s, ...at([[38, 36]])[0]!, 1.2));
	p.part(at([[44, 38], [51, 40.5], [44, 42]]), CREAM, 1);
	p.part(at(ellipse(44, 38, 1.6, 1.2, 8)), WHITE, 0.6);
	return p.done('0 0 280 80');
}

// A puff of smoke, 90 x 50, sitting on the brim.
function puff(): string {
	const p = new Paint(7401);
	for (const [x, y, r] of [[22, 34, 12], [40, 26, 15], [60, 30, 13], [72, 38, 10], [32, 40, 10], [52, 40, 11]] as const) p.part(ellipse(x, y, r, r * 0.85, 18), WHITE, 1.2);
	return p.done('0 0 90 50');
}

// The wand, 16 x 66: black with white ends, its tip at the top right corner.
function wand(): string {
	const p = new Paint(7501);
	const stick = capsule([[3.5, 63], [14, 2.2]], 1.9);
	p.part(stick, DARK, 1.3);
	edge(p, stick);
	p.part(capsule([[12.6, 10.4], [14, 2.2]], 2.1), WHITE, 1.1);
	p.part(capsule([[3.5, 63], [4.8, 55.5]], 2.1), WHITE, 1.1);
	return p.done('0 0 16 66');
}

write('cp-hat-stage', stage());
write('cp-hat-hats', hats());
write('cp-hat-tricks', tricks());
write('cp-hat-puff', puff());
write('cp-hat-wand', wand());
