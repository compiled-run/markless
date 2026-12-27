// Memory card, for the Storage "still there after a reload" sample: a handheld console in a clear shell, so its board shows: the CPU, the RAM chip, the memory card in its slot with the access light, the screen with its Snake grid, the cross pad and the A button.
// Run from website/: node --experimental-strip-types scripts/example-art/storage-reload-memory-card.ts
import { YELLOW, arc, dab, dot, draw, loop, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, jitter, roundRect } from '../../components/figures/ink/desk.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The console is 240 x 330: the shell x 16 to 224, y 6 to 318; the screen's glass x 44 to 196, y 24 to 104, its grid of 14 x 6 cells of 10 at x 50, y 39; the board shows from y 116 to 300.
const BEZEL = '#8d8f96';
const LCD = '#c5d6a0';
const CHIP = '#6f6c70';
const GOLD = '#e2c26a';
const SHELL = '#dfe9ee';

/** Runs `marks` and lifts its washes and dark ink out together, so later parts sit in front of it. */
function part(s: Sheet, marks: () => void): string {
	const from = s.wash.length;
	const ink = onAccent(s, marks);
	const wash = s.wash.slice(from);
	s.wash = s.wash.slice(0, from);
	return wash + ink;
}

const label = (x: number, y: number, text: string, size = 5.5, light = false) =>
	`<text x="${x}" y="${y}" font-family="ui-monospace,Menlo,monospace" font-size="${size}" font-weight="700" text-anchor="middle" fill="${light ? '#f4f1ea' : '#2d2a24'}">${text}</text>`;

// A chip: a body with legs along two sides (or four), a pin 1 dot and its part number.
function chip(s: Sheet, x0: number, y0: number, x1: number, y1: number, sides: 2 | 4): string {
	return part(s, () => {
		const legs: P[][] = [];
		for (let x = x0 + 4; x <= x1 - 3; x += 4) legs.push(box(x - 1, y0 - 3, x + 1, y0), box(x - 1, y1, x + 1, y1 + 3));
		if (sides === 4) for (let y = y0 + 4; y <= y1 - 3; y += 4) legs.push(box(x0 - 3, y - 1, x0, y + 1), box(x1, y - 1, x1 + 3, y + 1));
		for (const leg of legs) dab(s, leg, '#cfcac0');
		for (const leg of legs) loop(s, leg, 0.5);
		const body = roundRect(x0, y0, x1, y1, 1.5);
		dab(s, body, CHIP);
		loop(s, body, 1.3);
		dot(s, x0 + 3.5, y0 + 3.5, 1.1);
	});
}

function console_(): string {
	const s = sheet(6101);
	let marks = '';

	// The shell: clear plastic with a faint tint, a lip round the edge and four screws.
	const shell = roundRect(16, 6, 224, 318, 18);
	marks += part(s, () => {
		dab(s, shell, SHELL);
		loop(s, shell, 1.8);
		loop(s, roundRect(22, 12, 218, 312, 14), 0.6);
		for (const [x, y] of [[30, 20], [210, 20], [30, 304], [210, 304]] as P[]) {
			loop(s, ellipse(x, y, 3.4, 3.4, 12), 0.9);
			draw(s, [[x - 2, y - 2], [x + 2, y + 2]], 0.8);
		}
	});

	// The board, seen through the shell: green, with traces between the parts.
	marks += part(s, () => {
		const board = roundRect(26, 116, 214, 300, 6);
		dab(s, board, GREEN);
		loop(s, board, 1);
		for (const trace of [
			[[112, 136], [124, 136], [128, 132]],
			[[112, 146], [126, 146]],
			[[112, 156], [124, 156], [128, 160]],
			[[70, 170], [70, 184], [88, 184]],
			[[136, 184], [150, 184], [156, 178]],
			[[112, 206], [112, 280], [120, 288], [196, 288]],
			[[36, 176], [36, 206], [44, 212]],
			[[204, 200], [204, 280]],
		] as P[][])
			draw(s, trace, 0.7);
		for (const [x, y] of [[128, 132], [128, 160], [156, 178], [44, 212], [196, 288], [88, 184]] as P[]) loop(s, ellipse(x, y, 1.5, 1.5, 8), 0.6);
		for (const [x, y] of [[140, 196], [140, 202]] as P[]) {
			const cap = box(x, y, x + 8, y + 4);
			dab(s, cap, '#c9a36b');
			loop(s, cap, 0.6);
		}
		const crystal = roundRect(42, 180, 58, 192, 4);
		dab(s, crystal, '#cfcac0');
		loop(s, crystal, 0.9);
	});
	marks += chip(s, 92, 172, 132, 208, 4);
	marks += label(112, 194, 'CPU', 10, true);

	// The memory card slot, and the card in it, sticking out of the shell's right side.
	marks += part(s, () => {
		const slot = box(128, 124, 150, 170);
		dab(s, slot, '#b4b0a8');
		loop(s, slot, 1.1);
		for (let y = 129; y < 168; y += 5) draw(s, [[130, y], [137, y]], 0.6);
	});
	marks += part(s, () => {
		const card = roundRect(136, 126, 238, 168, 2.5);
		dab(s, card, BLUE);
		loop(s, card, 1.6);
		draw(s, [[238, 136], [228, 126]], 1.1);
		for (let y = 130; y < 166; y += 5) {
			const pad = box(138, y, 145, y + 3);
			dab(s, pad, GOLD);
			loop(s, pad, 0.4);
		}
		loop(s, roundRect(150, 132, 226, 162, 2), 0.7);
	});
	marks += label(188, 145, 'MEMORY', 10) + label(188, 157, 'CARD', 10);
	marks += label(174, 208, 'ACCESS', 7, true);

	// The screen: a grey bezel, a power light, the glass, and the grid's walls.
	marks += part(s, () => {
		const bezel = roundRect(30, 14, 210, 112, 8);
		dab(s, bezel, BEZEL);
		loop(s, bezel, 1.6);
		const glass = roundRect(44, 24, 196, 104, 3);
		dab(s, glass, LCD);
		loop(s, glass, 1.2);
		loop(s, box(49.5, 38.5, 190.5, 99.5), 0.7);
		const power = ellipse(37, 62, 2.6, 2.6, 10);
		dab(s, power, RED);
		loop(s, power, 0.7);
	});

	// The cross pad, a speaker grille, and the well the A button sits in.
	const pad: P[] = [[58, 226], [74, 226], [74, 242], [90, 242], [90, 258], [74, 258], [74, 274], [58, 274], [58, 258], [42, 258], [42, 242], [58, 242]];
	marks += part(s, () => {
		dab(s, ellipse(66, 250, 30, 30, 30), SHELL);
		loop(s, ellipse(66, 250, 30, 30, 30), 0.8);
		dab(s, pad, '#55565c');
		loop(s, pad, 1.4);
		const well = ellipse(170, 250, 30, 30, 30);
		dab(s, well, SHELL);
		loop(s, well, 0.9);
		for (let row = 0; row < 3; row++) for (let col = 0; col < 5; col++) dot(s, 150 + col * 8 - row * 3, 290 + row * 6, 1.3);
	});
	return finish(s, '0 0 240 330', [], marks);
}

// The A button, 48 x 48 per frame: 0 up, 1 pushed in.
function aButton(): string {
	const s = sheet(6501);
	let marks = '';
	for (const k of [0, 1]) {
		const cx = k * 48 + 24;
		marks += part(s, () => {
			const rim = ellipse(cx, 26, 21, 20, 30);
			dab(s, rim, '#a8474c');
			loop(s, rim, 1.4);
			const dome = ellipse(cx, k ? 25 : 22, 19, 18, 30);
			dab(s, dome, RED);
			loop(s, dome, 1.5);
			if (!k) draw(s, arc(cx - 3, 16, 10, 7, 200, 280, 8), 1.2);
		});
	}
	return finish(s, '0 0 96 48', [], marks);
}

// The access light and the RAM's glow, 16 x 16 each: a lit LED, and a soft yellow glow.
function light(): string {
	const s = sheet(6701);
	let marks = part(s, () => {
		dab(s, ellipse(8, 8, 7, 7, 16), '#ffb35c');
		const led = ellipse(8, 8, 3.6, 3.6, 14);
		dab(s, led, '#ff8a3d');
		loop(s, led, 0.9);
	});
	marks += part(s, () => {
		const off = ellipse(24, 8, 3.6, 3.6, 14);
		dab(s, off, '#8a6a5a');
		loop(s, off, 0.9);
	});
	return finish(s, '0 0 32 16', [], marks);
}

// The RAM chip, 84 x 48 per frame: 0 with the power off, 1 holding the score, with a yellow glow round it.
function ram(): string {
	const s = sheet(6801);
	let marks = '';
	for (const k of [0, 1]) {
		const x = k * 84;
		if (k) marks += part(s, () => dab(s, roundRect(x + 1, 1, x + 83, 47, 12), YELLOW));
		marks += chip(s, x + 6, 9, x + 78, 39, 2);
		marks += label(x + 42, 29, 'RAM', 12, true);
	}
	return finish(s, '0 0 168 48', [], marks);
}

// The grid's cells, 8 x 8 per frame: 0 the snake's body, 1 its head facing right, 2 an apple. A canvas draws them, so the file says its own size.
function cells(): string {
	const s = sheet(6901);
	const solid = (poly: P[]) => void (s.ink += pathOf(jitter(poly, s.seed++, 0.15), true));
	const lit = (poly: P[]) => `<path fill="${LCD}" d="${pathOf(poly, true)}"/>`;
	let marks = part(s, () => solid(roundRect(1, 1, 7, 7, 1.2)));
	marks += lit(roundRect(3, 3, 5, 5, 0.5));
	marks += part(s, () => solid(roundRect(8.7, 0.9, 15.3, 7.1, 2.4)));
	marks += lit(ellipse(13.4, 2.8, 0.85, 0.85, 8)) + lit(ellipse(13.4, 5.2, 0.85, 0.85, 8));
	marks += part(s, () => {
		solid(ellipse(20, 4.9, 2.7, 2.5, 14));
		draw(s, [[20, 2.6], [20.5, 0.9]], 0.5);
		solid(ellipse(21.7, 1.6, 1.1, 0.55, 8));
	});
	return finish(s, '0 0 24 8', [], marks).replace('<svg ', '<svg width="240" height="80" ');
}

write('sg-memory-card-console', console_());
write('sg-memory-card-a', aButton());
write('sg-memory-card-light', light());
write('sg-memory-card-ram', ram());
write('sg-memory-card-cells', cells());
