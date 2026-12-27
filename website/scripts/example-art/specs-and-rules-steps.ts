// The Specs and rules step-through, painted: a filing cabinet of specs with a page pulled out, a corkboard with a code change stapled to its spec change, and a rules press that prints AGENTS.md and CLAUDE.md from .ruler/AGENTS.md with an agent-files lamp.
// Run from website/: node --experimental-strip-types scripts/example-art/specs-and-rules-steps.ts
import { outline, stroke } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { arc, dot, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { finish } from './computed-chain-kit.ts';

const NAME = 'specs-rules';
const VIEW = '0 0 240 150';

// Each shape is its own layer: an opaque fill, then its dark ink, so later shapes cover earlier lines; the colors and ink stay the same in both themes.
function layers(s: Sheet) {
	const out: string[] = [];
	const take = (fill: string, marks: () => void) => {
		const [ink, hatch] = [s.ink.length, s.hatch.length];
		marks();
		const i = s.ink.slice(ink);
		const h = s.hatch.slice(hatch);
		s.ink = s.ink.slice(0, ink);
		s.hatch = s.hatch.slice(0, hatch);
		out.push(fill + (h ? `<path class="oah" d="${h}"/>` : '') + (i ? `<path class="oa" d="${i}"/>` : ''));
	};
	const ring = (pts: P[], w: number) => void (s.ink += outline(pts, { w, seed: s.seed++, heavy: 0.6, over: 0.3 }));
	const ink = (pts: P[], w: number) => void (s.ink += stroke(pts, { w, seed: s.seed++, over: 0 }));
	const d = (pts: P[]) => 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z';
	return {
		out,
		ring,
		ink,
		hatch: (poly: P[], angle: number, gap: number) => shade(s, poly, angle, gap),
		dot: (x: number, y: number, r: number) => dot(s, x, y, r),
		piece: (pts: P[], color: string, w: number, extra: () => void = () => {}) =>
			take(`<path fill="${color}" d="${d(pts)}"/>`, () => {
				if (w) ring(pts, w);
				extra();
			}),
		marks: (marks: () => void) => take('', marks),
	};
}
type Layers = ReturnType<typeof layers>;

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const capsule = (x0: number, x1: number, y: number, r: number): P[] => [...arc(x1, y, r, r, -90, 90, 7), ...arc(x0, y, r, r, 90, 270, 7)];
const paint = (seed: number, draw: (l: Layers) => void) => {
	const s = sheet(seed);
	const l = layers(s);
	draw(l);
	return finish(s, VIEW, [], l.out.join(''));
};
const frame = (l: Layers) => l.marks(() => l.ring(roundRect(1, 1, 239, 149, 6), 1.8));
const paper = (l: Layers, pts: P[], color = '#fbf7ee') => l.piece(pts, color, 1.3);

// Step 1, behind everything: a blue wall and a wooden floor.
write(
	`${NAME}-room`,
	paint(71001, (l) => {
		l.piece(box(0, 0, 240, 150), '#bfdbe8', 0);
		l.piece(box(-2, 136, 242, 152), '#e3c08e', 1.2, () => {
			for (const x of [30, 78, 126, 174, 222]) l.ink([[x, 136.6], [x - 6, 150]], 0.5);
		});
		l.piece(ellipse(80, 140, 74, 3.4, 30), '#c4a06e', 0);
		frame(l);
	}),
);

// Step 1, the page that slides out of the cabinet: plain paper with a folded corner and a red clip.
write(
	`${NAME}-page`,
	paint(71101, (l) => {
		paper(l, [[156, 16], [226, 16], [234, 24], [234, 126], [156, 126]]);
		l.piece([[226, 16], [226, 24], [234, 24]], '#e8dfc8', 1);
		l.marks(() => {
			for (const [y, end] of [[86, 226], [94, 222], [102, 226], [110, 214], [118, 200]] as const) l.ink([[162, y], [end, y]], 0.5);
		});
	}),
);

// Step 1, the cabinet: four drawers, each with a card holder and a handle; the second card is yellow, the one you open.
const DRAWERS = [14, 45, 76, 107];
write(
	`${NAME}-cabinet`,
	paint(71201, (l) => {
		for (const x of [16, 134]) l.piece(box(x, 136, x + 10, 142), '#3d3a34', 0);
		l.piece(roundRect(8, 8, 152, 140, 3), '#6f9f6a', 1.8, () => l.hatch(box(146, 10, 151, 139), -0.5, 1.6));
		l.piece(roundRect(14, DRAWERS[1]!, 146, DRAWERS[1]! + 29, 2), '#3d3a34', 0);
		DRAWERS.forEach((y, i) => i === 1 || drawer(l, y, '#fbf7ee'));
	}),
);

write(
	`${NAME}-drawer`,
	paint(71301, (l) => drawer(l, DRAWERS[1]!, '#ffe07a')),
);

function drawer(l: Layers, y: number, card: string) {
	l.piece(roundRect(14, y, 146, y + 29, 2), '#8fc07a', 1.3);
	l.piece(box(22, y + 5, 138, y + 17), card, 1);
	l.piece(capsule(68, 92, y + 23, 2), '#4a4d57', 1);
}

// Step 2: a corkboard in a wooden frame, a card pinned at the top, and two sheets overlapping where the staple goes.
write(
	`${NAME}-board`,
	paint(72001, (l) => {
		l.piece(box(0, 0, 240, 150), '#a86f45', 0);
		l.piece(roundRect(7, 7, 233, 143, 2), '#d9a86c', 1.4, () => {
			for (let i = 0; i < 60; i++) {
				const x = 12 + ((i * 37) % 216);
				const y = 12 + ((i * 53) % 128);
				l.dot(x, y, 0.45);
			}
		});
		paper(l, box(62, 13, 178, 37));
		l.piece(ellipse(120, 13, 3.4, 3.4, 14), '#e0605a', 1.2);
		paper(l, box(20, 46, 220, 96), '#dff0fb');
		paper(l, [[28, 82], [226, 78], [228, 130], [30, 134]], '#fff1c4');
		frame(l);
	}),
);

// Step 2, the staple that joins the two sheets, its own layer so it can be driven in.
write(
	`${NAME}-staple`,
	paint(72101, (l) => {
		l.piece([[30, 84], [60, 84], [61.6, 85.6], [61.6, 93], [58.4, 93], [58.4, 87.4], [31.6, 87.4], [31.6, 93], [28.4, 93], [28.4, 85.6]], '#c9ccd3', 1.2);
	}),
);

// Steps 3 and 4: a yellow print room, the source sheet in at the top left, the press with its plates, two printed sheets below, arrows between.
write(
	`${NAME}-press`,
	paint(73001, (l) => {
		l.piece(box(0, 0, 240, 150), '#f6d68a', 0);
		l.piece(box(-2, 142, 242, 152), '#c9a77a', 1.2);
		paper(l, box(8, 9, 110, 52));
		l.marks(() => {
			l.ink([[113, 30], [123, 30]], 1.3);
			l.ink([[118.4, 26], [123.4, 30], [118.4, 34]], 1.3);
		});
		l.piece(roundRect(126, 6, 234, 68, 3), '#7fb0d8', 1.8, () => l.hatch(box(228, 8, 233, 67), -0.5, 1.6));
		l.piece(box(134, 12, 226, 30), '#fbf7ee', 1.1);
		l.piece(box(134, 36, 226, 56), '#fbf7ee', 1.1);
		l.piece(ellipse(145, 46, 6.2, 6.2, 20), '#3d3a34', 0);
		l.piece(ellipse(145, 46, 4.4, 4.4, 18), '#d8d3cb', 0.9);
		l.piece(box(150, 62, 210, 67), '#2d2a24', 0);
		l.marks(() => {
			l.ink([[160, 69], [110, 72.6], [64, 73], [62, 79]], 1.2);
			l.ink([[58.6, 76], [62, 80], [65.4, 76]], 1.2);
			l.ink([[192, 69], [192, 79]], 1.2);
			l.ink([[188.6, 76], [192, 80], [195.4, 76]], 1.2);
		});
		paper(l, box(8, 82, 116, 138));
		paper(l, box(124, 82, 232, 138));
		frame(l);
	}),
);

// The lamp's glass when the check fails and when it passes.
for (const [name, color, seed] of [['red', '#e0503f', 73101], ['green', '#4fae62', 73201]] as const)
	write(`${NAME}-lamp-${name}`, paint(seed, (l) => l.piece(ellipse(145, 46, 4.4, 4.4, 18), color, 0.9)));
