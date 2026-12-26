// Gub, the monster for the Events "read the right property" trial: a shaggy one-eyed body, a face per mood, and a speech bubble.
import { PINK, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { seeded } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { darkInk, onPaper } from './events-controls-kit.ts';

const VIEW = '0 0 160 170';
const C = { x: 80, y: 100, rx: 50, ry: 52 };
const FUR = '#c7b5ea';

// The shaggy outline: swept tufts of fur all round, each a little different.
function shag(): P[] {
	const rnd = seeded(8111);
	const pts: P[] = [];
	const at = (a: number, r: number): P => [C.x + Math.cos(a) * C.rx * r, C.y + Math.sin(a) * C.ry * r];
	let a = 0;
	while (a < Math.PI * 2 - 0.12) {
		const step = Math.min(0.2 + rnd() * 0.16, Math.PI * 2 - a);
		const long = 1.05 + rnd() * 0.15;
		const curl = rnd() < 0.3;
		pts.push(at(a, 0.96), at(a + step * 0.4, (1 + long) / 2 + 0.02), at(a + step * 0.75, long));
		if (curl) pts.push(at(a + step * 0.62, long - 0.04));
		pts.push(at(a + step * 0.8, 1));
		a += step;
	}
	return pts;
}

function body(): string {
	const s = sheet(8101);
	const fur = shag();
	const horns: P[][] = [
		[[52, 58], [40, 40], [36, 22], [46, 34], [62, 52]],
		[[98, 52], [114, 34], [124, 22], [120, 40], [108, 58]],
	];
	const feet = [ellipse(60, 156, 15, 7, 16), ellipse(100, 156, 15, 7, 16)];
	const arms: P[][] = [
		[[32, 104], [16, 112], [12, 124], [20, 122], [34, 116]],
		[[128, 104], [144, 110], [150, 122], [142, 121], [126, 116]],
	];
	const belly = ellipse(80, 138, 24, 13, 24);

	shade(s, [[34, 160], [126, 160], [122, 166], [38, 166]], 0.55, 2.2);
	for (const horn of horns) {
		dab(s, horn, '#fffaf0');
		loop(s, horn, 1.4);
		draw(s, [horn[0] ?? [0, 0], horn[2] ?? [0, 0]].map(([x, y], i) => [x + (i ? 0 : 4), y] as P), 0.6);
	}
	for (const foot of feet) {
		dab(s, foot, FUR);
		loop(s, foot, 1.5);
	}
	for (const arm of arms) {
		dab(s, arm, FUR);
		loop(s, arm, 1.4);
	}
	dab(s, fur, FUR);
	loop(s, fur, 1.7);
	dab(s, belly, PINK);
	draw(s, arc(80, 138, 24, 13, 200, 340, 12), 0.9);
	shade(s, [...arc(C.x, C.y, C.rx, C.ry, -40, 60, 14), ...arc(C.x, C.y, C.rx * 0.78, C.ry * 0.8, 60, -40, 14)], -0.9, 2.6);
	for (const [x, y, k] of [[48, 76, 1], [60, 64, -1], [104, 70, 1], [114, 96, -1], [44, 112, 1], [56, 140, -1], [110, 140, 1]] as [number, number, number][]) {
		draw(s, [[x, y], [x + k * 1.6, y - 3], [x + k * 3.6, y - 4.4]], 0.7);
		draw(s, [[x + 3, y + 1], [x + 3 + k * 1.4, y - 2], [x + 3 + k * 3.2, y - 3.2]], 0.6);
	}
	return darkInk(s, VIEW);
}

// Each face sits on the same spot: one big eye at (80, 86), the mouth below.
function face(mood: 'happy' | 'grumpy'): string {
	const s = sheet(mood === 'happy' ? 8201 : 8251);
	const eye = ellipse(80, 86, 17, 16, 28);
	if (mood === 'grumpy') {
		dab(s, eye, '#fffaf0');
		loop(s, eye, 1.6);
		dot(s, 80, 89, 6);
		dot(s, 77.5, 86.5, 1.3);
	}
	if (mood === 'happy') {
		draw(s, arc(80, 92, 14, 11, 200, 340, 14), 2);
		dab(s, ellipse(54, 102, 6, 4, 12), PINK);
		dab(s, ellipse(106, 102, 6, 4, 12), PINK);
		const mouth: P[] = [...arc(80, 106, 20, 4, 180, 360, 12).reverse(), ...arc(80, 106, 20, 16, 0, 180, 16)];
		dab(s, mouth, '#7a3b3b');
		dab(s, ellipse(80, 116, 9, 4.5, 14), '#f0848f');
		loop(s, mouth, 1.6);
		for (const x of [68, 92]) loop(s, [[x - 3, 105.5], [x + 3, 105.5], [x, 111]], 1);
	}
	if (mood === 'grumpy') {
		dab(s, [[62, 70], [98, 70], [98, 73], [62, 83]], FUR);
		draw(s, [[60, 83], [100, 71]], 2.2);
		draw(s, arc(80, 120, 13, 7, 200, 340, 12), 1.8);
		loop(s, [[72, 115], [76, 115.5], [74, 110]], 1);
	}
	return darkInk(s, VIEW);
}

// A speech bubble the CSS stretches round the words; its tail points down left.
function bubble(): string {
	const s = sheet(8401);
	const shape: P[] = [[8, 6], [112, 4], [116, 50], [40, 52], [22, 66], [26, 52], [6, 50]];
	shade(s, [[112, 10], [116, 10], [116, 50], [112, 50]], -0.9, 1.4);
	loop(s, shape, 1.6);
	return onPaper(s, '0 0 120 70', [[shape]]).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

write('events-controls-gub', body());
write('events-controls-gub-happy', face('happy'));
write('events-controls-gub-grumpy', face('grumpy'));
write('events-controls-bubble', bubble());
