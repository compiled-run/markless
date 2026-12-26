// Dusty the robot vacuum's year in review, for The big idea's "arrives finished" playground: the robot, its party hat, a sofa it gets stuck under, a sock, a bed it hides under, and its trail.
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';

// Everything sits on a pastel card in both themes, so every mark is dark ink.
function card(seed: number, view: string, body: (s: Sheet) => void): string {
	const s = sheet(seed);
	const marks = onAccent(s, () => body(s));
	return finish(s, view, [], marks);
}

const SHELL = '#e6e1d6';
const TOP = '#f3efe7';
const TURRET = '#b9b2a6';
const LED = '#5fbf6a';

// The robot, 120 x 56: a squat disc seen from a little above, its laser turret on top, a side brush at the front left.
function robot(s: Sheet) {
	shade(s, ellipse(62, 45, 48, 4, 24), 0, 1.5);
	const side: P[] = [...arc(60, 20, 52, 13, 180, 360, 20), [112, 32], ...arc(60, 32, 52, 13, 0, 180, 20), [8, 20]];
	dab(s, side, SHELL);
	dab(s, ellipse(60, 20, 52, 13, 32), TOP);
	loop(s, side, 1.7);
	draw(s, arc(60, 20, 52, 13, 8, 172, 22), 1.3);
	shade(s, [...arc(60, 20, 52, 13, 15, 75, 10), ...arc(60, 32, 52, 13, 75, 15, 10)], -1.2, 2);
	const visor: P[] = [...arc(60, 23.5, 52, 13, 62, 118, 10), ...arc(60, 28.5, 52, 13, 118, 62, 10)];
	dab(s, visor, '#3b3630');
	loop(s, visor, 1.1);
	dab(s, ellipse(72, 38, 2.6, 1.2, 8), LED);
	const turret: P[] = [...arc(64, 8, 14, 4.4, 180, 360, 12), [78, 15], ...arc(64, 15, 14, 4.4, 0, 180, 12), [50, 8]];
	dab(s, turret, TURRET);
	loop(s, turret, 1.4);
	draw(s, arc(64, 8, 14, 4.4, 10, 170, 12), 1);
	shade(s, [[68, 11], [78, 9], [78, 15], [68, 19]], -1.2, 1.4);
	loop(s, ellipse(36, 18, 6, 2, 12), 0.9);
	for (const a of [140, 175, 210, 245, 280]) {
		const r = (a * Math.PI) / 180;
		draw(s, [[18, 42], [18 + Math.cos(r) * 13, 42 + Math.sin(r) * 4.5]], 0.9);
	}
	dot(s, 18, 42, 2);
}

// A paper party hat, 40 x 44, stripes and a pompom.
function hat(s: Sheet) {
	const cone: P[] = [[4, 40], [20, 6], [36, 40]];
	dab(s, cone, '#f7a8c4');
	for (const [a, b] of [[[9, 30], [27, 17]], [[13, 38], [32, 25]]] as [P, P][]) draw(s, [a, b], 1);
	loop(s, cone, 1.5);
	draw(s, arc(20, 40, 16, 3, 0, 180, 12), 1.2);
	dab(s, ellipse(20, 6, 4.5, 4.5, 10), '#ffd84d');
	loop(s, ellipse(20, 6, 4.5, 4.5, 10), 1.1);
}

// The path it drove, a loop of dust across the floor, 240 x 60.
function trail(s: Sheet) {
	const path: P[] = Array.from({ length: 90 }, (_, i) => {
		const t = i / 89;
		return [6 + t * 214, 38 + Math.sin(t * Math.PI * 3) * 11] as P;
	});
	for (const k of [-2.5, 2.5]) draw(s, path.map(([x, y]) => [x, y + k] as P), 0.7);
	draw(s, [[0, 57], [240, 56]], 1.6);
	for (const [x, y] of [[30, 14], [92, 52], [160, 16], [214, 48]] as P[]) loop(s, ellipse(x, y, 3.4, 2, 8), 0.7);
}

// A sofa seen from the front, 220 x 130, with a gap underneath just lower than the robot's turret.
function sofa(s: Sheet, front: boolean) {
	const COVER = '#7fb0d8';
	if (!front) {
		shade(s, box(28, 96, 192, 124), 0.25, 2.4);
		shade(s, box(28, 100, 192, 124), -0.25, 3.2);
		for (const x of [30, 182]) {
			dab(s, roundRect(x, 104, x + 8, 126, 2), '#8a6a4a');
			loop(s, roundRect(x, 104, x + 8, 126, 2), 1.3);
		}
		const back = roundRect(30, 14, 190, 70, 10);
		dab(s, back, COVER);
		loop(s, back, 1.8);
		for (const x of [60, 110, 160]) draw(s, [[x, 22], [x + 1, 62]], 0.8);
		for (const x of [36, 86, 136]) for (const y of [30, 50]) dot(s, x + 24, y, 1.1);
		return;
	}
	const seats = [roundRect(36, 62, 112, 84, 7), roundRect(108, 62, 184, 84, 7)];
	const base = roundRect(22, 80, 198, 104, 5);
	const arms = [roundRect(8, 42, 40, 104, 12), roundRect(180, 42, 212, 104, 12)];
	for (const part of [base, ...seats, ...arms]) dab(s, part, COVER);
	loop(s, base, 1.8);
	for (const seat of seats) loop(s, seat, 1.6);
	for (const arm of arms) {
		loop(s, arm, 1.8);
		shade(s, arm.filter(([x]) => x > (arm[0]![0] + arm[2]![0]) / 2 - 4), -1.1, 2);
	}
	shade(s, box(24, 92, 196, 103), -0.3, 2);
	for (const x of [30, 46, 62, 78, 94, 110, 126, 142, 158, 174, 190]) draw(s, [[x, 103], [x + 1, 107]], 0.7);
}

// A sock, 46 x 30: stripes at the top, a heel and a toe.
function sock(s: Sheet) {
	const shape: P[] = [[4, 4], [18, 3], [19, 14], [36, 15], [43, 20], [41, 27], [28, 28], [12, 27], [5, 20]];
	dab(s, shape, '#f3efe7');
	dab(s, [[4, 4], [18, 3], [18.6, 10], [4.6, 11]], '#e07a6a');
	dab(s, [[36, 15], [43, 20], [41, 27], [36, 27.5]], '#e07a6a');
	loop(s, shape, 1.4);
	draw(s, [[4.4, 8], [18.4, 7]], 0.9);
	draw(s, [[4.6, 11], [18.6, 10]], 0.9);
	draw(s, arc(12, 24, 6, 4, 180, 300, 8), 0.7);
}

// A bed seen from the side, 230 x 140: the duvet hangs nearly to the floor and leaves a dark gap.
function bed(s: Sheet) {
	shade(s, box(14, 110, 216, 132), 0.3, 1.6);
	shade(s, box(14, 110, 216, 132), -0.4, 2);
	for (const x of [14, 208]) {
		dab(s, roundRect(x, 100, x + 9, 134, 2), '#8a6a4a');
		loop(s, roundRect(x, 100, x + 9, 134, 2), 1.3);
	}
	const head = roundRect(6, 20, 30, 110, 6);
	dab(s, head, '#8a6a4a');
	loop(s, head, 1.8);
	const pillow = roundRect(32, 44, 86, 66, 10);
	dab(s, pillow, '#f3efe7');
	loop(s, pillow, 1.5);
	const duvet: P[] = [[70, 58], [120, 50], [180, 56], [220, 62], [224, 90], [222, 110], [200, 112], [170, 108], [140, 113], [110, 108], [80, 112], [52, 108], [30, 110], [30, 66]];
	dab(s, duvet, '#c8a2d8');
	loop(s, duvet, 1.8);
	for (const x of [96, 150, 196]) draw(s, [[x, 60], [x - 4, 108]], 0.7);
	for (const [x, y] of [[60, 120], [150, 124], [190, 120]] as P[]) loop(s, ellipse(x, y, 4, 2.4, 8), 0.7);
}

write('dusty', card(7301, '0 0 120 50', robot));
write('dusty-hat', card(7331, '0 0 40 44', hat));
write('dusty-trail', card(7361, '0 0 240 60', trail));
write('dusty-sofa', card(7391, '0 0 220 130', (s) => sofa(s, false)));
write('dusty-sofa-front', card(7421, '0 0 220 130', (s) => sofa(s, true)));
write('dusty-sock', card(7451, '0 0 46 30', sock));
write('dusty-bed', card(7481, '0 0 230 140', bed));
