// The ringing phone for the Async "show something while you wait" sample: a hall table with a desk phone and three speed-dial keys, its handset and cord, and the far end of the line: a phone ringing, then Gran, the plumber or the school.
import { PINK, YELLOW, arc, dab, dot, draw, guy, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// The hall is 240 x 300. The table top runs at y 236; the phone's body stands on it from x 24 to 216 and y 162 to 232, with its three keys at y 186 to 228; the handset rests on the cradle at y 132 to 164.
const TABLE = 236;
const BODY: P[] = [[26, 232], [214, 232], [207, 186], [199, 168], [186, 160], [54, 160], [41, 168], [33, 186]];

function hall(): string {
	const s = sheet(4101);
	const paper: P[][] = [];
	let marks = '';

	// Striped wallpaper, a skirting line, a framed picture of the sea and the socket the phone is wired to.
	const gaps: [number, number, number, number][] = [[68, 172, 24, 98], [212, 234, 148, 172], [28, 212, 146, 240]];
	for (let x = 14; x < 240; x += 14) {
		let y = 0;
		for (const [x0, x1, y0, y1] of gaps) {
			if (x < x0 || x > x1) continue;
			if (y0 > y) draw(s, [[x, y], [x + 0.2, y0]], 0.4);
			y = y1;
		}
		if (y < TABLE - 12) draw(s, [[x, y], [x + 0.2, TABLE - 12]], 0.4);
	}
	const frame = roundRect(70, 26, 170, 96, 3);
	const sea = box(78, 34, 162, 88);
	paper.push(frame);
	loop(s, frame, 1.6);
	dab(s, box(78, 62, 162, 88), BLUE);
	marks += onAccent(s, () => {
		loop(s, sea, 1);
		for (const y of [68, 76, 83]) draw(s, Array.from({ length: 22 }, (_, i): P => [80 + i * 3.8, y + Math.sin(i * 1.2) * 1.2]), 0.6);
	});
	dab(s, ellipse(140, 46, 7, 7, 14), YELLOW);
	marks += onAccent(s, () => loop(s, ellipse(140, 46, 7, 7, 14), 0.9));
	draw(s, [[104, 54], [108, 50], [112, 54]], 0.8);
	draw(s, [[112, 50], [116, 46], [120, 50]], 0.8);
	const socket = roundRect(214, 150, 232, 170, 2);
	paper.push(socket);
	loop(s, socket, 1.1);
	dot(s, 223, 160, 1.6);
	draw(s, [[223, 170], [224, 186], [216, 196], [208, 204]], 1);

	// The table: its top, its front with a drawer and a knob, and the shadow under the phone.
	const top: P[] = [[0, TABLE - 10], [240, TABLE - 10], [240, TABLE + 4], [0, TABLE + 4]];
	const front = box(0, TABLE + 4, 240, 300);
	paper.push(top, front);
	draw(s, [[0, TABLE - 10], [240, TABLE - 9.6]], 1.6);
	draw(s, [[0, TABLE + 4], [240, TABLE + 4.4]], 1.6);
	loop(s, roundRect(40, TABLE + 18, 200, TABLE + 52, 3), 1.2);
	loop(s, ellipse(120, TABLE + 35, 5, 5, 14), 1.1);
	shade(s, box(0, TABLE + 56, 240, 300), -0.9, 3.2);
	for (const x of [6, 234]) draw(s, [[x, TABLE + 4], [x, 300]], 1.3);
	shade(s, [[30, 233], [210, 233], [214, 238], [26, 238]], -0.9, 1.5);

	// The phone's body, the cradle's two prongs and the panel the keys sit in.
	dab(s, BODY, RED);
	marks += onAccent(s, () => {
		loop(s, BODY, 2);
		loop(s, roundRect(36, 182, 204, 230, 6), 1.2);
		draw(s, [[40, 176], [200, 176]], 0.7);
		for (const x of [56, 184]) loop(s, [...arc(x, 160, 13, 12, 180, 360, 10)], 1.5);
		shade(s, [[199, 170], [204, 180], [212, 230], [205, 230], [199, 186]], -0.9, 1.6);
		shade(s, [[44, 163], [196, 163], [198, 172], [42, 172]], -0.2, 3.2);
	});
	return finish(s, '0 0 240 300', paper, marks);
}

// The handset, 190 x 40: earpiece on the right, mouthpiece on the left, joined by a curved grip.
function handset(): string {
	const s = sheet(4201);
	const grip: P[] = [...arc(95, 46, 82, 30, 196, 344, 18), ...arc(95, 46, 66, 18, 340, 200, 16)];
	const ends = [roundRect(4, 18, 44, 38, 7), roundRect(146, 18, 186, 38, 7)];
	for (const part of [grip, ...ends]) dab(s, part, RED);
	const marks = onAccent(s, () => {
		loop(s, grip, 1.8);
		for (const end of ends) loop(s, end, 1.8);
		for (const cx of [24, 166]) for (const dx of [-6, 0, 6]) dot(s, cx + dx, 31, 1);
		shade(s, arc(95, 46, 76, 24, 200, 340, 14), -0.9, 1.8);
	});
	return finish(s, '0 0 190 40', [], marks);
}

// The coiled cord, 14 wide, stretched to whatever height the handset is lifted to.
function cord(): string {
	const s = sheet(4301);
	draw(s, Array.from({ length: 121 }, (_, i): P => [7 + Math.sin(i * 0.55) * 5, i * 0.5]), 1.1);
	return finish(s, '0 0 14 60', []).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// The speech panel, 240 x 110: a rounded card with a tail pointing down at the earpiece.
function bubble(): string {
	const s = sheet(4401);
	const card: P[] = [...roundRect(6, 4, 234, 100, 12).slice(0, 12), [204, 100], [214, 110], [190, 100], ...roundRect(6, 4, 234, 100, 12).slice(12)];
	loop(s, card, 1.8);
	return finish(s, '0 0 240 110', [card]);
}

// The far end, 90 x 90 frames: a phone ringing on its own, then Gran, the plumber and the school office.
function ringing(): string {
	const s = sheet(4501);
	const body: P[] = [[22, 74], [68, 74], [62, 44], [28, 44]];
	const dial = ellipse(45, 60, 10, 10, 20);
	const set: P[] = [...arc(45, 46, 28, 10, 192, 348, 14), ...arc(45, 46, 20, 4, 340, 200, 10)];
	dab(s, body, YELLOW);
	dab(s, set, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, body, 1.6);
		loop(s, dial, 1.1);
		for (let i = 0; i < 8; i++) {
			const a = (i / 8) * Math.PI * 2;
			dot(s, 45 + Math.cos(a) * 6.5, 60 + Math.sin(a) * 6.5, 0.9);
		}
		loop(s, set, 1.6);
	});
	for (const side of [-1, 1])
		for (const r of [30, 37]) draw(s, arc(45, 50, r, r, side < 0 ? 200 : -20, side < 0 ? 160 : 20, 8), 1.2);
	draw(s, [[16, 78], [74, 78]], 1.2);
	return finish(s, '0 0 90 90', [body], marks);
}

const people = [
	guy({ seed: 4601, hair: 'curly', grey: true, glasses: true, wrinkles: true, mouth: 'smile', top: 'crew', accent: [PINK, 'cheek'], bust: true }),
	guy({ seed: 4611, hair: 'flat', eyes: 'lids', mouth: 'smirk', beard: 'full', top: 'tee', accent: [BLUE, 'shoulder'], bust: true }),
	guy({ seed: 4621, hair: 'long', glasses: true, mouth: 'flat', top: 'blazer', accent: [YELLOW, 'chest'], bust: true }),
];

function far(): string {
	const frames = [ringing(), ...people].map((one, i) => one.replace('<svg ', `<svg x="${i * 90}" width="90" height="90" `));
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 90">${frames.join('')}</svg>`;
}

write('as-phone-hall', hall());
write('as-phone-handset', handset());
write('as-phone-cord', cord());
write('as-phone-bubble', bubble());
write('as-phone-far', far());
