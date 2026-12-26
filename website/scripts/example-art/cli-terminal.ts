// The CLI page's terminal: a dark monitor on an apricot wall, standing on a wooden desk, with three big keycaps in front of it. The screen's text is set by the page.
// Run from website/: node --experimental-strip-types scripts/example-art/cli-terminal.ts
import { outline, pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { finish } from './computed-chain-kit.ts';

const NAME = 'cli-terminal';

// Every shape is an opaque fill with its dark ink over it, so the scene keeps its colors in both themes.
function layers(s: Sheet) {
	const out: string[] = [];
	const piece = (pts: P[], colour: string, w: number, extra: () => void = () => {}) => {
		const [ink, hatch] = [s.ink.length, s.hatch.length];
		if (w) s.ink += outline(pts, { w, seed: s.seed++, heavy: 0.6, over: 0.3 });
		extra();
		const i = s.ink.slice(ink);
		const h = s.hatch.slice(hatch);
		s.ink = s.ink.slice(0, ink);
		s.hatch = s.hatch.slice(0, hatch);
		out.push(`<path fill="${colour}" d="${pathOf(pts, true)}"/>` + (h ? `<path class="oah" d="${h}"/>` : '') + (i ? `<path class="oa" d="${i}"/>` : ''));
	};
	return { out, piece, hatch: (poly: P[], angle: number, gap: number) => shade(s, poly, angle, gap) };
}
type Layers = ReturnType<typeof layers>;

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

const WALL = '#f2c48a';
const DESK = '#b97a4a';
const BEZEL = '#2f323d';
const SCREEN = '#1b1e27';
const BAR = '#3b3f4e';

interface Layout {
	readonly w: number;
	readonly h: number;
	/** Where the desk's top edge is. */
	readonly desk: number;
	/** The monitor's outer edge, then the screen inside it. */
	readonly monitor: readonly [number, number, number, number];
	readonly screen: readonly [number, number, number, number];
	/** The window bar's height at the top of the screen. */
	readonly bar: number;
	/** A plant on the desk beside the keys, if there is room. */
	readonly plant?: P;
}

function scene(seed: number, at: Layout): string {
	const s = sheet(seed);
	const l = layers(s);
	const { w, h, desk } = at;
	l.piece(box(-2, -2, w + 2, desk), WALL, 0);
	l.piece(box(-2, desk, w + 2, h + 2), DESK, 1.2, () => {
		for (const y of [desk + (h - desk) * 0.45, desk + (h - desk) * 0.8]) s.ink += outline([[-1, y], [w + 1, y + 0.6]], { w: 0.5, seed: s.seed++, over: 0 }, false);
		l.hatch(box(0, desk + 1, w, desk + 4), -0.2, 1.4);
	});
	const [mx0, my0, mx1, my1] = at.monitor;
	const [sx0, sy0, sx1, sy1] = at.screen;
	l.piece(roundRect(mx0 + 3, my0 + 4, mx1 + 3, my1 + 3, 6), 'rgba(45,42,36,.35)', 0);
	l.piece(roundRect(mx0, my0, mx1, my1, 6), BEZEL, 1.6);
	l.piece(roundRect(sx0, sy0, sx1, sy1, 3), SCREEN, 0.9);
	l.piece(roundRect(sx0, sy0, sx1, sy0 + at.bar, 2.4), BAR, 0);
	const r = at.bar * 0.22;
	['#e0605a', '#ffd84d', '#8fc07a'].forEach((c, i) => l.piece(ellipse(sx0 + at.bar * 0.7 + i * at.bar * 0.62, sy0 + at.bar / 2, r, r, 12), c, 0.5));
	if (at.plant) plant(l, at.plant);
	return finish(s, `0 0 ${w} ${h}`, [], l.out.join(''));
}

// A small potted cactus, its pot's base at `base`.
function plant(l: Layers, [x, y]: P) {
	l.piece(roundRect(x - 3, y - 24, x + 3, y - 7, 3), '#7fbd6e', 1, () => l.hatch(box(x + 1, y - 23, x + 2.6, y - 8), 1.2, 1));
	l.piece(roundRect(x - 9, y - 18, x - 4, y - 11, 2.4), '#7fbd6e', 0.9);
	l.piece(roundRect(x - 6.4, y - 9, x + 6.4, y, 1.4), '#e0705f', 1.2);
}

// One keycap, `w` by `h`: a darker skirt, the top it is pressed on lighter and smaller.
function key(seed: number, w: number, h: number, side: string, top: string): string {
	const s = sheet(seed);
	const l = layers(s);
	l.piece(roundRect(1, 1.5, w - 1, h - 1, 4), side, 1.3);
	l.piece(roundRect(3.6, 2.4, w - 3.6, h - 6, 3), top, 0.9);
	return finish(s, `0 0 ${w} ${h}`, [], l.out.join(''));
}

export const WIDE: Layout = { w: 360, h: 190, desk: 148, monitor: [20, 4, 340, 146], screen: [26, 10, 334, 140], bar: 10, plant: [348, 184] };
export const NARROW: Layout = { w: 180, h: 182, desk: 142, monitor: [4, 4, 176, 140], screen: [8, 8, 172, 136], bar: 9 };

write(`${NAME}-wide`, scene(71001, WIDE));
write(`${NAME}-narrow`, scene(71101, NARROW));
const CREAM: [string, string] = ['#cdbf9f', '#f8f0dc'];
const LIT: [string, string] = ['#d4a92a', '#ffd84d'];
write(`${NAME}-key-wide`, key(71201, 90, 30, ...CREAM));
write(`${NAME}-key-wide-lit`, key(71201, 90, 30, ...LIT));
write(`${NAME}-key-narrow`, key(71301, 54, 26, ...CREAM));
write(`${NAME}-key-narrow-lit`, key(71301, 54, 26, ...LIT));
