// The car radio, for the Storage "first visit gets the starting value" sample: a dashboard at night, an old radio with a lit FM dial, its tuning knob, a dash speaker and the open fuse panel.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 200. The dial window runs x 22 to 170, y 100 to 134; 87.5 MHz sits at x 30 and 108 at x 162. The knob is centred at (200, 118).
const AMBER = '#ffd27a';
const CHROME = '#d6d8d4';
const LOW = 30;
const SPAN = 132;
const xOf = (mhz: number) => LOW + ((mhz - 87.5) / 20.5) * SPAN;
const FONT = "font-family='Helvetica Neue, Arial, sans-serif' font-weight='700'";

/** Runs `marks` and lifts its washes and dark ink out together, so later parts sit in front of it. */
function part(s: Sheet, marks: () => void): string {
	const from = s.wash.length;
	const ink = onAccent(s, marks);
	const wash = s.wash.slice(from);
	s.wash = s.wash.slice(0, from);
	return wash + ink;
}

const label = (x: number, y: number, size: number, text: string, anchor = 'middle') =>
	`<text x='${x}' y='${y}' font-size='${size}' text-anchor='${anchor}' ${FONT} fill='#2d2a24'>${text}</text>`;

function dashboard(): string {
	const s = sheet(9101);
	const paper: P[][] = [];
	let marks = '';

	// Through the windscreen: stars, a moon, hills, the road to the horizon and its lamps.
	for (const [x, y] of [[40, 14], [70, 24], [160, 12], [196, 26], [100, 30]] as P[]) {
		draw(s, [[x - 2, y], [x + 2, y]], 0.7);
		draw(s, [[x, y - 2], [x, y + 2]], 0.7);
	}
	const moon: P[] = [...arc(178, 24, 7, 7, 60, 300, 14), ...arc(181.5, 22.5, 5.2, 6.6, 255, 115, 10)];
	dab(s, moon, YELLOW);
	marks += onAccent(s, () => loop(s, moon, 1));
	draw(s, [[14, 52], [50, 44], [84, 50], [110, 46], [150, 50], [190, 42], [226, 52]], 1);
	draw(s, [[24, 76], [116, 52]], 1.3);
	draw(s, [[216, 76], [124, 52]], 1.3);
	for (const [y0, y1] of [[54, 57], [60, 65], [69, 76]] as P[]) draw(s, [[120, y0], [120, y1]], 1.4);
	for (const [x, top, base] of [[150, 40, 58], [168, 34, 64], [194, 26, 74]] as [number, number, number][]) {
		draw(s, [[x, base], [x, top], [x - 6, top + 1]], 1);
		const glow = ellipse(x - 7, top + 3, 2.6, 1.6, 10);
		dab(s, glow, YELLOW);
		marks += onAccent(s, () => loop(s, glow, 0.7));
	}

	// The windscreen's frame and the mirror.
	draw(s, [[0, 4], [240, 4]], 1.8);
	draw(s, [[0, 74], [20, 4]], 2.4);
	draw(s, [[240, 74], [220, 4]], 2.4);
	const mirror = roundRect(98, 10, 142, 22, 4);
	paper.push(mirror);
	loop(s, mirror, 1.3);
	draw(s, [[120, 4], [120, 10]], 1.4);
	shade(s, roundRect(101, 13, 139, 19, 3), -0.9, 2.6);

	// The dash: its top, the panel and two vents either side of the radio.
	const dash: P[] = [[0, 200], [0, 84], [60, 78], [120, 76], [180, 78], [240, 84], [240, 200]];
	paper.push(dash);
	draw(s, [[0, 84], [60, 78], [120, 76], [180, 78], [240, 84]], 1.8);
	draw(s, [[0, 88], [60, 82.4], [120, 80.6], [180, 82.4], [240, 88]], 0.8);
	shade(s, [[0, 84], [60, 78], [120, 76], [180, 78], [240, 84], [240, 88], [180, 82.4], [120, 80.6], [60, 82.4], [0, 88]], -0.9, 1.6);

	// The radio's chrome face, the lit dial window and the cassette door under it.
	const face = roundRect(12, 92, 230, 158, 5);
	marks += part(s, () => {
		dab(s, face, CHROME);
		loop(s, face, 1.8);
		loop(s, roundRect(16, 96, 226, 154, 4), 0.7);
	});
	const window = box(22, 100, 170, 134);
	marks += part(s, () => {
		dab(s, window, AMBER);
		loop(s, window, 1.4);
		for (let mhz = 88; mhz <= 108; mhz++) {
			const x = xOf(mhz);
			const major = mhz % 4 === 0;
			draw(s, [[x, 120], [x, major ? 113 : 116.5]], major ? 1 : 0.6);
		}
		draw(s, [[xOf(87.5), 120], [xOf(108), 120]], 0.8);
	});
	let numbers = '';
	for (let mhz = 88; mhz <= 108; mhz += 4) numbers += label(xOf(mhz), 110, 9, String(mhz));
	numbers += label(25, 131.5, 7.5, 'FM', 'start') + label(167, 131.5, 7.5, 'MHz', 'end');
	marks += numbers;
	marks += part(s, () => {
		const door = roundRect(22, 140, 170, 152, 2);
		loop(s, door, 1.2);
		draw(s, [[28, 146], [164, 146]], 1.4);
		shade(s, roundRect(24, 142, 168, 150, 1), -0.9, 1.4);
	});
	// The stereo lamp's ring and word, low in the middle of the dial.
	marks += part(s, () => loop(s, ellipse(88, 128.5, 3, 3, 12), 0.9));
	marks += label(93, 131.2, 6.5, 'STEREO', 'start');

	// The fuse panel under the dash, its cover off, a row of blade fuses with a gap for the radio's at x 52.
	const cover = box(6, 162, 98, 198);
	paper.push(cover);
	loop(s, cover, 1.4);
	loop(s, box(9, 165, 95, 195), 0.6);
	const fuses: [number, string][] = [[16, BLUE], [28, YELLOW], [40, GREEN], [64, BLUE], [76, YELLOW], [88, GREEN]];
	for (const [x, colour] of fuses) {
		const blade = box(x - 4, 177, x + 4, 191);
		dab(s, blade, colour);
		marks += onAccent(s, () => {
			loop(s, blade, 0.9);
			draw(s, [[x - 2.5, 181], [x + 2.5, 181]], 0.6);
		});
	}
	const slot = box(48, 188, 56, 192);
	marks += part(s, () => {
		s.wash += `<path fill="#2d2a24" d="M${slot.map(([x, y]) => `${x} ${y}`).join('L')}Z"/>`;
	});
	draw(s, [[9, 192], [95, 192]], 0.8);

	// The dash speaker on the right.
	const grille = ellipse(212, 180, 15, 12, 30);
	paper.push(grille);
	loop(s, grille, 1.4);
	for (let row = -2; row <= 2; row++)
		for (let col = -3; col <= 3; col++) {
			const [x, y] = [212 + col * 4 + (row % 2 ? 2 : 0), 180 + row * 4];
			if (Math.hypot((x - 212) / 13, (y - 180) / 10) < 1) dot(s, x, y, 0.7);
		}

	return finish(s, '0 0 240 200', paper, marks);
}

// The radio fuse, 12 x 24: a red blade fuse whose two legs show when it is pulled up out of the panel.
function fuse(): string {
	const s = sheet(9301);
	let marks = '';
	const body = box(2, 1, 10, 15);
	marks += part(s, () => {
		dab(s, body, RED);
		loop(s, body, 1);
		draw(s, [[3.5, 5], [8.5, 5]], 0.6);
	});
	const legs = [box(3, 15, 4.8, 23), box(7.2, 15, 9, 23)];
	for (const leg of legs) loop(s, leg, 0.8);
	return finish(s, '0 0 12 24', legs, marks);
}

// The tuning knob, 44 x 44: a ridged wheel with a white line so a turn shows.
function knob(): string {
	const s = sheet(9401);
	const wheel = ellipse(22, 22, 19, 19, 44);
	let marks = part(s, () => {
		dab(s, wheel, CHROME);
		loop(s, wheel, 1.8);
		for (let i = 0; i < 24; i++) {
			const a = (i * 15 * Math.PI) / 180;
			draw(s, [[22 + Math.cos(a) * 15.5, 22 + Math.sin(a) * 15.5], [22 + Math.cos(a) * 18.5, 22 + Math.sin(a) * 18.5]], 0.8);
		}
		loop(s, ellipse(22, 22, 12, 12, 30), 1.1);
		shade(s, arc(22, 22, 12, 12, -30, 110, 14).concat([[22, 22]]), -0.9, 1.8);
	});
	const mark = box(20.8, 5, 23.2, 13);
	dab(s, mark, YELLOW);
	marks += onAccent(s, () => loop(s, mark, 0.8));
	return finish(s, '0 0 44 44', [], marks);
}

// The stereo lamp, 10 x 10 per frame, a bulb centred in each so it sits inside the dial's ring: 0 dark, 1 lit with a glow.
function lamp(): string {
	const circle = (cx: number, r: number, fill: string, opacity = 1) => `<circle cx='${cx}' cy='5' r='${r}' fill='${fill}' opacity='${opacity}'/>`;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10">${circle(5, 2.2, '#8a8478')}${circle(15, 4.8, RED, 0.45)}${circle(15, 2.4, '#ff6a4a')}</svg>`;
}

// What comes out of the speaker, 60 x 40 per frame: 0 the hiss of static, 1 music.
function sound(): string {
	const s = sheet(9601);
	for (const [y, len] of [[8, 16], [18, 22], [28, 14]] as P[]) {
		const pts: P[] = [];
		for (let i = 0; i <= 8; i++) pts.push([6 + (i * len) / 8, y + (i % 2 ? -2.4 : 2.4)]);
		draw(s, pts, 1);
	}
	let marks = '';
	for (const [x, y] of [[70, 20], [86, 12], [100, 26]] as P[]) {
		const head = ellipse(x, y, 3.2, 2.4, 12);
		dab(s, head, BLUE);
		marks += onAccent(s, () => loop(s, head, 1));
		draw(s, [[x + 3, y], [x + 3, y - 11], [x + 7, y - 8]], 1.1);
	}
	return finish(s, '0 0 120 40', [], marks);
}

write('sg-car-radio-dashboard', dashboard());
write('sg-car-radio-fuse', fuse());
write('sg-car-radio-knob', knob());
write('sg-car-radio-lamp', lamp());
write('sg-car-radio-sound', sound());
