// The drum kit for Diagnostics "a warning names a real bug": a front view of a small kit on a rug; the stands are the scene, each drum and cymbal its own drawing.
// Run from website/: node --experimental-strip-types scripts/example-art/diag2-warn-drums.ts
import { arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-chain-kit.ts';

const SHELL = '#e07a6a';
const HEAD = '#f4f1ea';
const CHROME = '#c3c9d6';
const BRASS = '#e6c36a';
const RUG = '#c9b8de';

// The scene is 240 x 150 with the rug's top edge at y 140.
const GROUND = 140;

// Each piece's box in scene units; the CSS places its button on the same box.
export const BOX = {
	crash: [14, 16, 60, 26],
	floor: [26, 74, 52, 50],
	tom: [118, 40, 38, 30],
	kick: [86, 68, 74, 72],
	snare: [162, 84, 46, 26],
	hihat: [196, 52, 38, 18],
} as const;

const view = (name: keyof typeof BOX) => BOX[name].join(' ');

// A drum seen from the front: a shell between two rims, the top head showing as a flat ellipse.
function drum(s: Sheet, cx: number, top: number, rx: number, ry: number, height: number, lugs: number, colour: string): { marks: string; paper: P[][] } {
	const bottom = top + height;
	const front = (y: number) => arc(cx, y, rx, ry, 0, 180, 20);
	const shell: P[] = [...front(top), ...front(bottom).reverse()];
	const head = ellipse(cx, top, rx, ry, 32);
	const marks = onAccent(s, () => {
		dab(s, shell, colour);
		dab(s, head, HEAD);
		loop(s, [...arc(cx, top, rx, ry, 180, 360, 20), ...front(bottom)], 1.6);
		loop(s, head, 1.4);
		draw(s, arc(cx, top + 2, rx, ry, 8, 172, 18), 0.9);
		draw(s, arc(cx, bottom - 2, rx, ry, 8, 172, 18), 0.9);
		for (let k = 0; k < lugs; k++) {
			const a = ((k + 0.5) / lugs) * Math.PI;
			const x = cx - Math.cos(a) * rx * 0.92;
			const y = Math.sin(a) * ry;
			draw(s, [[x, top + y + 4], [x, bottom + y - 4]], 1.6);
		}
		shade(s, [...arc(cx, top + 2, rx, ry, 0, 60, 8), ...arc(cx, bottom - 2, rx, ry, 60, 0, 8)], -0.9, 1.8);
	});
	return { marks, paper: [shell, head] };
}

// A cymbal tipped slightly toward the reader: a thin brass disc, its bell and two rings of lathe marks.
function cymbal(s: Sheet, cx: number, cy: number, rx: number, ry: number, tilt: number): { marks: string; paper: P[][] } {
	const turn = (pts: P[]): P[] => pts.map(([x, y]) => {
		const [dx, dy] = [x - cx, y - cy];
		return [cx + dx * Math.cos(tilt) - dy * Math.sin(tilt), cy + dx * Math.sin(tilt) + dy * Math.cos(tilt)] as P;
	});
	const disc = turn(ellipse(cx, cy, rx, ry, 40));
	const bell = turn([...arc(cx, cy, rx * 0.2, ry * 1.1, 180, 360, 12), ...arc(cx, cy, rx * 0.2, ry * 0.45, 0, 180, 12)]);
	const marks = onAccent(s, () => {
		dab(s, disc, BRASS);
		loop(s, disc, 1.5);
		loop(s, bell, 1.2);
		if (rx < 20) return;
		draw(s, turn(arc(cx, cy, rx * 0.62, ry * 0.62, 10, 170, 14)), 0.7);
		draw(s, turn(arc(cx, cy, rx * 0.8, ry * 0.8, 200, 340, 14)), 0.7);
		shade(s, turn([...arc(cx, cy, rx, ry, 10, 80, 8), ...arc(cx, cy, rx * 0.5, ry * 0.5, 80, 10, 6)]), -0.9, 1.6);
	});
	return { marks, paper: [disc] };
}

// The rug, the ground line and every stand, leg and mount: what stays still.
function scene(): string {
	const s = sheet(7301);
	const rug: P[] = [[10, GROUND], [230, GROUND], [238, 148], [2, 148]];
	const marks = onAccent(s, () => {
		dab(s, rug, RUG);
		loop(s, rug, 1.3);
		for (const x of [20, 60, 100, 140, 180, 220]) draw(s, [[x, GROUND + 2], [x - 2, 147]], 0.6);
	});
	draw(s, [[0, GROUND], [10, GROUND]], 1.4);
	draw(s, [[230, GROUND], [240, GROUND]], 1.4);

	const tripod = (x: number, top: number, spread: number) => {
		draw(s, [[x, top], [x, GROUND - 8]], 1.4);
		draw(s, [[x, GROUND - 10], [x - spread, GROUND - 0.5]], 1.2);
		draw(s, [[x, GROUND - 10], [x + spread, GROUND - 0.5]], 1.2);
		draw(s, [[x, GROUND - 10], [x + 1, GROUND - 1]], 1);
	};
	// The crash on a boom: a tall pole leaning into the kit, behind the floor tom.
	tripod(30, 60, 9);
	draw(s, [[30, 60], [44, 24]], 1.4);
	// The floor tom's three legs.
	for (const [x0, x1] of [[30, 26], [74, 78], [52, 53]] as const) draw(s, [[x0, 100], [x1, GROUND - 1]], 1.3);
	// The bass drum's spurs, and the tom's mount from its top.
	draw(s, [[94, 124], [84, GROUND - 1]], 1.4);
	draw(s, [[150, 124], [160, GROUND - 1]], 1.4);
	draw(s, [[134, 66], [128, 74]], 2);
	// The snare's stand and the arms that hold it.
	tripod(185, 106, 12);
	draw(s, [[185, 108], [172, 104]], 1.1);
	draw(s, [[185, 108], [198, 104]], 1.1);
	// The hi-hat's stand and pedal.
	tripod(215, 62, 10);
	draw(s, [[215, GROUND - 2], [225, GROUND - 4]], 2.4);
	return finish(s, '0 0 240 150', [rug], marks);
}

function floor(): string {
	const s = sheet(7331);
	const { marks, paper } = drum(s, 52, 82, 22, 6, 38, 4, SHELL);
	return finish(s, view('floor'), paper, marks);
}

function tom(): string {
	const s = sheet(7351);
	const { marks, paper } = drum(s, 137, 46, 16, 4.5, 19, 3, SHELL);
	return finish(s, view('tom'), paper, marks);
}

function snare(): string {
	const s = sheet(7371);
	const { marks, paper } = drum(s, 185, 90, 20, 5, 13, 5, CHROME);
	return finish(s, view('snare'), paper, marks);
}

// The bass drum from the front: a red shell ring round a cream head, held by claws.
function kick(): string {
	const s = sheet(7391);
	const [cx, cy, r] = [123, 103, 35];
	const ring = ellipse(cx, cy, r, r, 48);
	const head = ellipse(cx, cy, r - 5, r - 5, 44);
	const port = ellipse(cx + 12, cy + 14, 5, 5, 16);
	const marks = onAccent(s, () => {
		dab(s, ring, SHELL);
		dab(s, head, HEAD);
		loop(s, ring, 1.8);
		loop(s, head, 1.4);
		loop(s, port, 1.1);
		for (let k = 0; k < 8; k++) {
			const a = (k / 8) * Math.PI * 2 + 0.2;
			draw(s, [[cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6)], [cx + Math.cos(a) * (r + 1), cy + Math.sin(a) * (r + 1)]], 2);
		}
		draw(s, arc(cx, cy, r - 12, r - 12, 200, 250, 8), 0.7);
		shade(s, [...arc(cx, cy, r, r, -40, 60, 12), ...arc(cx, cy, r - 5, r - 5, 60, -40, 12)], -0.9, 1.6);
	});
	return finish(s, view('kick'), [ring], marks);
}

function crash(): string {
	const s = sheet(7411);
	const { marks, paper } = cymbal(s, 44, 27, 26, 5, -0.12);
	return finish(s, view('crash'), paper, marks);
}

// Two closed cymbals on the hi-hat's rod.
function hihat(): string {
	const s = sheet(7431);
	const lower: P[] = [...arc(215, 61, 16, 3, 0, 180, 20), ...arc(215, 61, 16, 1.2, 180, 360, 20)];
	const marks = onAccent(s, () => dab(s, lower, BRASS)) + onAccent(s, () => loop(s, lower, 1.3));
	const upper = cymbal(s, 215, 59, 16, 3, 0);
	draw(s, [[215, 53], [215, 56]], 1.4);
	return finish(s, view('hihat'), [lower, ...upper.paper], marks + upper.marks);
}

write('diag2-drums-scene', scene());
write('diag2-drums-floor', floor());
write('diag2-drums-tom', tom());
write('diag2-drums-snare', snare());
write('diag2-drums-kick', kick());
write('diag2-drums-crash', crash());
write('diag2-drums-hihat', hihat());
