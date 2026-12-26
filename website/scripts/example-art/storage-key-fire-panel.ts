// The corridor wall for the Storage "one key" fire panel: the main panel at reception, the repeater by the back door, and the kitchen's call point and bell between them, joined by red fire cable.
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { RED, box, finish, onAccent } from './computed-chain-kit.ts';

// The wall is 240 x 170 with the floor at y 166. Panels sit at x 6 to 90 and x 150 to 234, y 34 to 158; the call point is centred at (120, 100), the bell at (120, 46).
const FLOOR = 166;
const CASE = '#e9e3d4';
const LCD = '#24302a';
const CABLE = '#d9604f';

function wall(): string {
	const s = sheet(8801);
	const paper: P[][] = [];
	draw(s, [[0, FLOOR], [240, FLOOR + 0.4]], 1.8);
	draw(s, [[0, FLOOR - 7], [240, FLOOR - 6.7]], 1.1);
	shade(s, box(0, FLOOR - 6.5, 240, FLOOR - 0.5), -0.9, 3);
	draw(s, [[0, 8], [240, 8.3]], 1.2);

	// The red fire cable: down from the ceiling to the bell and the call point, and along to each panel's top.
	const lines = `<path fill="none" stroke="${CABLE}" stroke-width="1.8" stroke-linecap="round" d="M120 8V30M124 60V84M48 11V34M192 11V34M48 11.2H192"/>`;
	const cable = onAccent(s, () => {
		for (const [x, y] of [[48, 22], [192, 22], [120, 19], [124, 72]] as P[]) loop(s, roundRect(x - 2.4, y - 1.5, x + 2.4, y + 1.5, 0.6), 0.7);
		for (const x of [84, 120, 156]) loop(s, roundRect(x - 1.5, 8.8, x + 1.5, 13.6, 0.6), 0.7);
	});

	// A plate under the call point for the kitchen door beside it.
	const plate = roundRect(102, 124, 138, 136, 1.6);
	paper.push(plate);
	loop(s, plate, 1);
	for (const [x, y] of [[104.5, 130], [135.5, 130]] as P[]) dot(s, x, y, 0.6);

	return finish(s, '0 0 240 170', paper, lines + cable);
}

// One panel's case, 84 x 124: the name plate, the screen, a lamp for each zone, the key switch and the Reset key's recess.
function panel(): string {
	const s = sheet(8831);
	const paper: P[][] = [];
	const body = roundRect(2, 2, 82, 122, 4);
	dab(s, body, CASE);
	let marks = onAccent(s, () => {
		loop(s, body, 1.8);
		shade(s, box(76, 6, 81, 118), -0.9, 1.8);
		loop(s, roundRect(8, 5, 76, 17, 1.5), 1);
		for (const [x, y] of [[6, 6], [78, 6], [6, 118], [78, 118]] as P[]) dot(s, x, y, 0.8);
	});
	const lcd = roundRect(9, 22, 75, 44, 2);
	s.wash += `<path fill="${LCD}" d="M${lcd.map(([x, y]) => `${x} ${y}`).join('L')}Z"/>`;
	marks += onAccent(s, () => {
		loop(s, lcd, 1.2);
		draw(s, [[8, 50], [76, 50]], 0.6);
		for (const y of [60, 76]) loop(s, ellipse(14, y, 3.6, 3.6, 16), 1);
		draw(s, [[8, 94], [76, 94]], 0.6);
		loop(s, ellipse(18, 108, 7, 7, 22), 1.2);
		loop(s, roundRect(16.6, 102.5, 19.4, 113.5, 1), 0.9);
		loop(s, roundRect(32, 99, 77, 117, 2.5), 0.9);
	});
	return finish(s, '0 0 84 124', paper, marks);
}

// A lamp lit red, 14 x 14 round the case's dark lamp, with short rays for its glow.
function lamp(): string {
	const s = sheet(8861);
	const bulb = ellipse(7, 7, 3.8, 3.8, 16);
	dab(s, bulb, '#ff4a3a');
	const marks = onAccent(s, () => {
		loop(s, bulb, 1);
		dot(s, 6, 6, 0.6);
	});
	for (let i = 0; i < 8; i++) {
		const a = (i * 45 * Math.PI) / 180;
		draw(s, [[7 + Math.cos(a) * 5, 7 + Math.sin(a) * 5], [7 + Math.cos(a) * 6.6, 7 + Math.sin(a) * 6.6]], 0.6);
	}
	return finish(s, '0 0 14 14', [], marks);
}

// The call point in two frames of 40 x 40: as fitted, then pressed with the striped flag showing.
function callPoint(): string {
	const s = sheet(8871);
	let marks = '';
	for (const frame of [0, 1]) {
		const ox = frame * 40;
		const body = roundRect(ox + 2, 2, ox + 38, 38, 3);
		dab(s, body, RED);
		const window = roundRect(ox + 8, 10, ox + 32, 32, 1.5);
		const sunk = frame === 1;
		marks += onAccent(s, () => {
			loop(s, body, 1.8);
			loop(s, window, sunk ? 1.6 : 1.1);
			if (sunk) {
				loop(s, roundRect(ox + 10, 12, ox + 30, 30, 1), 0.8);
				shade(s, box(ox + 10, 12, ox + 30, 14.5), -0.9, 1);
			}
			for (const [x, y] of [[ox + 5, 5], [ox + 35, 5], [ox + 5, 35], [ox + 35, 35]] as P[]) dot(s, x, y, 0.6);
		});
		s.wash += `<path fill="#fbf7ef" d="M${window.map(([x, y]) => `${x} ${y}`).join('L')}Z"/>`;
		if (sunk) {
			const flag = box(ox + 10, 25, ox + 30, 30);
			s.wash += `<path fill="#ffd84d" d="M${flag.map(([x, y]) => `${x} ${y}`).join('L')}Z"/>`;
			for (let i = 0; i < 5; i++) {
				const x = ox + 10 + i * 4.2;
				const stripe: P[] = [[x, 30], [x + 2.2, 25], [x + 4.2, 25], [x + 2, 30]];
				s.wash += `<path fill="#2d2a24" d="M${stripe.map(([px, py]) => `${Math.min(px, ox + 30)} ${py}`).join('L')}Z"/>`;
			}
		}
	}
	return finish(s, '0 0 80 40', [], marks);
}

// The bell, 32 x 32: a red dome on its back box, with the striker at its centre.
function bell(): string {
	const s = sheet(8891);
	const dome = ellipse(16, 17, 13, 13, 30);
	dab(s, dome, RED);
	const marks = onAccent(s, () => {
		loop(s, dome, 1.7);
		loop(s, ellipse(16, 17, 8.5, 8.5, 22), 0.8);
		loop(s, ellipse(16, 17, 2.6, 2.6, 10), 1.1);
		draw(s, arc(16, 17, 11, 11, 200, 250, 6), 0.8);
	});
	return finish(s, '0 0 32 32', [], marks);
}

write('storage-key-fire-wall', wall());
write('storage-key-fire-case', panel());
write('storage-key-fire-lamp', lamp());
write('storage-key-fire-point', callPoint());
write('storage-key-fire-bell', bell());
