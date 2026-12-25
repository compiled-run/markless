// The layer cake take: a kitchen wall and table, the cake's layers as a strip that repeats, its board, a plate, the cake knife, and three toppings.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-slice-1.ts
import { line, outline, pathOf, stroke } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { arc, dot, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { finish } from './computed-chain-kit.ts';

const NAME = 'pages-slice-1';

// Each shape is an opaque fill, then its ink; the scene keeps its colors and dark ink in both themes.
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
	return {
		out,
		ink,
		pen: (pts: P[], w: number) => void (s.ink += line(pts, { w, seed: s.seed++, over: 0.2 })),
		hatch: (poly: P[], angle: number, gap: number) => shade(s, poly, angle, gap),
		dot: (x: number, y: number, r: number) => dot(s, x, y, r),
		piece: (pts: P[], color: string, w: number, extra: () => void = () => {}) =>
			take(`<path fill="${color}" d="${pathOf(pts, true)}"/>`, () => {
				if (w) ring(pts, w);
				extra();
			}),
		bare: (marks: () => void) => take('', marks),
	};
}
type Layers = ReturnType<typeof layers>;

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const wavy = (x0: number, x1: number, y: number, height: number, period: number): P[] =>
	Array.from({ length: Math.round((x1 - x0) / 1) + 1 }, (_, i) => [x0 + i, y + Math.sin(((x0 + i) / period) * Math.PI * 2) * height] as P);

function art(seed: number, view: string, draw: (l: Layers) => void, stretch = false): string {
	const s = sheet(seed);
	const l = layers(s);
	draw(l);
	const out = finish(s, view, [], l.out.join(''));
	return stretch ? out.replace('<svg ', '<svg preserveAspectRatio="none" ') : out;
}

// The kitchen, 200 x 200: a tiled wall, the knife rack top left, a shelf of toppings top right, the wooden table from y 104, and a place card at the bottom for the label.
write(
	`${NAME}-scene`,
	art(81001, '0 0 200 200', (l) => {
		l.piece(box(-2, -2, 202, 106), '#f6cdbf', 0, () => {
			for (let y = 22; y < 104; y += 22) l.ink([[0, y], [200, y + 0.4]], 0.35);
			for (let row = 0; row < 5; row++)
				for (let x = (row % 2) * 11 + 22; x < 200; x += 22) l.ink([[x, row * 22], [x + 0.2, row * 22 + 22]], 0.35);
		});
		// The knife rack, a dark bar on two pegs.
		l.piece(roundRect(10, 7, 58, 13, 2), '#6b4a3a', 1.3, () => l.hatch(box(11, 10, 57, 12.6), 0.2, 1.4));
		for (const x of [14, 54]) l.piece(ellipse(x, 10, 1.4, 1.4, 10), '#c9c2b4', 0.7);
		// The shelf and its brackets.
		l.piece(box(116, 47, 196, 52), '#a8714a', 1.3, () => l.hatch(box(117, 50, 195, 51.6), 0.15, 1.6));
		for (const x of [126, 186]) l.piece([[x - 2, 52], [x + 2, 52], [x + 2, 62], [x - 2, 54]], '#8a5a3a', 1);
		// A small bowl under each topping.
		for (const cx of [136, 156, 176]) l.piece([...arc(cx, 40, 8.4, 7, 0, 180, 12), [cx - 8.4, 40]], '#fbf3e4', 1.2, () => l.ink([[cx - 8, 40.4], [cx + 8, 40.2]], 0.7));
		// The table, side on: its top from y 104, planks below.
		l.piece(box(-2, 104, 202, 202), '#d99a5e', 1.6, () => {
			for (const y of [131, 158, 185]) l.ink([[0, y], [200, y + 0.6]], 0.6);
			for (const [x, y] of [[40, 117], [150, 124], [92, 146], [20, 170], [168, 166], [120, 192]] as const) l.ink([[x, y], [x + 14, y + 0.6]], 0.45);
		});
		l.piece(box(-2, 104, 202, 108), '#c98a50', 1.2);
		// The place card the label sits on.
		l.piece(roundRect(12, 165, 188, 196, 3), '#fbf3e4', 1.4);
	}),
);

// The cake's side, 40 x 40, repeating along the cake: frosting on top, sponge, jam, a deep cream band for the piped letters, jam, sponge.
write(
	`${NAME}-layers`,
	art(81101, '0 0 40 40', (l) => {
		const band = (y0: number, y1: number, color: string, wobble: number) =>
			l.piece([...wavy(-1, 41, y0, wobble, 20), ...wavy(-1, 41, y1, wobble, 20).reverse()], color, 0);
		band(-1, 41, '#f4c86e', 0);
		band(15, 17.4, '#d6435a', 0);
		band(17.4, 31, '#fff4df', 0);
		band(31, 33.4, '#d6435a', 0);
		band(-1, 7.4, '#fff9f0', 0);
		l.bare(() => {
			for (const [y, w] of [[7.4, 0.9], [15, 0.6], [17.4, 0.6], [31, 0.6], [33.4, 0.6]] as const) l.ink(wavy(-1, 41, y, 0, 20), w);
			l.ink([[-1, 0.8], [41, 0.8]], 1.3);
			l.ink([[-1, 39.3], [41, 39.3]], 1.3);
			for (const [x, y] of [[6, 11], [17, 10], [29, 12], [35, 10.4], [11, 36], [24, 37], [34, 35.6]] as const) l.dot(x, y, 0.45);
		});
	}),
);

// The cake board, stretched to the cake's length.
write(
	`${NAME}-board`,
	art(81201, '0 0 100 6', (l) => {
		l.piece(box(0.6, 0.6, 99.4, 5.4), '#e9c25a', 0.9, () => l.ink([[1, 2.4], [99, 2.4]], 0.4));
	}, true),
);

// A plate side on, stretched to the slice.
write(
	`${NAME}-plate`,
	art(81301, '0 0 60 8', (l) => {
		l.piece([[1, 1], [59, 1], [52, 7], [8, 7]], '#ffffff', 0.9, () => {
			l.ink([[3, 2.6], [57, 2.6]], 0.5);
			l.ink([[10, 6], [50, 6]], 0.5);
		});
	}, true),
);

// The cake knife, standing blade down: pink handle, a rivet, a broad silver blade to a round tip.
write(
	`${NAME}-knife`,
	art(81401, '0 0 16 64', (l) => {
		l.piece(roundRect(4.6, 1, 11.4, 22, 3), '#ef6fa0', 1.1, () => {
			l.dot(8, 7, 0.7);
			l.dot(8, 15, 0.7);
		});
		l.piece(roundRect(4, 21, 12, 24, 1), '#b9b4ab', 0.9);
		l.piece([[4.6, 24], [12, 24], [12, 56], ...arc(8.6, 56, 3.4, 6.4, 0, 120, 8), [4.6, 40]], '#e4e8ee', 1.1, () => {
			l.ink([[10.2, 27], [10.2, 52]], 0.4);
		});
	}),
);

// Three toppings side by side, 20 x 20 each: a cherry, a strawberry, a square of chocolate.
write(
	`${NAME}-toppings`,
	art(81501, '0 0 60 20', (l) => {
		l.piece(ellipse(10, 13, 5.6, 5.2, 22), '#d7263d', 1.2, () => l.dot(8, 11, 0.6));
		l.bare(() => l.ink([[10.4, 8], [11.6, 4], [14.6, 1.6]], 0.9));
		l.piece([[23.4, 7.6], [36.6, 7.6], [34, 15], [30, 19], [26, 15]], '#e8364a', 1.2, () => {
			for (const [x, y] of [[27, 10], [30, 11], [33, 10], [28.4, 14], [31.6, 14], [30, 16.6]] as const) l.dot(x, y, 0.45);
		});
		l.piece([[24, 7.6], [27, 4.4], [30, 6.4], [33, 4.4], [36, 7.6], [30, 8.8]], '#4f9a3c', 0.9);
		l.piece(box(43, 6, 57, 18), '#6b3b26', 1.3, () => {
			l.ink([[50, 6.4], [50, 17.6]], 0.6);
			l.ink([[43.4, 12], [56.6, 12]], 0.6);
		});
	}),
);
