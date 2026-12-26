// The jack-in-the-box for the Pages trial: every scene piece shares one 160 x 230 sheet, so the CSS stacks them without offsets.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

// The scene is 160 x 190: the box pieces are drawn 40 lower, and the spring and its riders 12 to the right.
const SCENE = '0 40 160 190';
const JACK = '12 0 160 190';
const GROUND = 222;
const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// The ground, the box's front with its name plate, and the stub the crank turns on.
function front(): string {
	const s = sheet(7301);
	shade(s, [[6, GROUND], [150, GROUND], [152, 229], [4, 229]], -0.9, 2.2);
	draw(s, [[2, GROUND], [156, GROUND]], 1.6);
	const face = roundRect(24, 140, 112, GROUND, 2);
	const plate = roundRect(32, 164, 104, 196, 2.5);
	loop(s, face, 1.8);
	shade(s, box(104, 142, 111, 221), -0.9, 1.8);
	for (const [x, y] of [[29, 145], [107, 145], [29, 217], [107, 217]] as const) dot(s, x, y, 1.1);
	draw(s, [[30, 206], [46, 206]], 0.7);
	draw(s, [[88, 152], [104, 152]], 0.7);
	loop(s, plate, 1.5);
	const stub = box(112, 177, 127, 183);
	loop(s, stub, 1.4);
	return finish(s, SCENE, [face, plate, stub]);
}

// The lid, hinged at the box's top left corner (24, 140).
function lid(): string {
	const s = sheet(7331);
	const slab = roundRect(20, 133, 116, 141, 2);
	dab(s, slab, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, slab, 1.6);
		shade(s, box(22, 138, 114, 140), -0.9, 1.4);
	});
	return finish(s, SCENE, [slab], marks);
}

// The crank, 60 x 60, upright; it turns about its hub at (30, 30), which sits at (130, 180) on the sheet.
function crank(): string {
	const s = sheet(7351);
	const arm: P[] = [[27.6, 31], [27.6, 13], [32.4, 13], [32.4, 31]];
	loop(s, arm, 1.5);
	const knob = roundRect(20.5, 0.5, 39.5, 17.5, 6.5);
	dab(s, knob, PINK);
	const marks = onAccent(s, () => {
		loop(s, knob, 1.6);
		draw(s, [[25, 5], [25, 13]], 0.8);
	});
	const hub = ellipse(30, 30, 5, 5, 14);
	loop(s, hub, 1.5);
	dot(s, 30, 30, 1.3);
	return finish(s, '0 0 60 60', [arm, hub], marks);
}

// The spring, stretched out: from the box floor at y 176 up to its cap at y 68.
function spring(): string {
	const s = sheet(7371);
	const coils = 7;
	const points: P[] = [];
	for (let i = 0; i <= coils * 24; i++) {
		const t = (i / 24) * Math.PI * 2;
		points.push([80 + Math.sin(t) * 11, 176 - (i / (coils * 24)) * 104 + Math.cos(t) * 2.2]);
	}
	draw(s, points, 1.4);
	const cap = roundRect(68, 68, 92, 74, 2);
	loop(s, cap, 1.5);
	return finish(s, JACK, [cap]);
}

// A rubber chicken, squawking, standing on the spring's cap.
function chicken(): string {
	const s = sheet(7391);
	const neck: P[] = [[71, 69], [72, 58], [71, 47], [87, 47], [88, 58], [91, 69]];
	const head = ellipse(78, 32, 17, 16, 32);
	const comb: P[] = [[64, 22], [61, 13], [67, 10], [71, 15], [73, 6], [80, 4], [82, 12], [87, 7], [93, 11], [91, 19]];
	const beakTop: P[] = [[92, 24], [121, 28], [94, 33]];
	const beakLow: P[] = [[94, 37], [116, 47], [92, 43]];
	const mouth: P[] = [[94, 33], [100, 34], [94, 37]];
	const wattle = ellipse(93, 49, 3.5, 5.5, 14);
	dab(s, neck, YELLOW);
	dab(s, head, YELLOW);
	dab(s, comb, PINK);
	dab(s, wattle, PINK);
	dab(s, beakTop, YELLOW);
	dab(s, beakLow, YELLOW);
	const marks = onAccent(s, () => {
		draw(s, [[71, 69], [72, 58], [71, 47]], 1.6);
		draw(s, [[87, 47], [88, 58], [91, 69]], 1.6);
		loop(s, head, 1.7);
		loop(s, comb, 1.4);
		loop(s, wattle, 1.2);
		loop(s, beakTop, 1.5);
		loop(s, beakLow, 1.5);
		loop(s, mouth, 1);
		for (const x of [74, 86]) {
			loop(s, ellipse(x, 28, 4.6, 5.4, 16), 1.3);
			dot(s, x + 1, 26.5, 1.9);
		}
		draw(s, [[69, 20], [77, 22]], 1.2);
		draw(s, [[83, 22], [90, 19]], 1.2);
		for (const y of [55, 61]) draw(s, arc(80, y, 7, 2, 20, 160, 6), 0.7);
		shade(s, [[84, 49], [88, 49], [90, 68], [86, 68]], -0.9, 1.6);
	});
	return finish(s, JACK, [], marks);
}

// What 404.tsui puts on the spring: a little sign on a stick.
function sign(): string {
	const s = sheet(7411);
	draw(s, [[80, 68], [80, 58]], 1.5);
	const board = roundRect(60, 36, 100, 58, 2.5);
	loop(s, board, 1.6);
	shade(s, box(95, 38, 99, 57), -0.9, 1.5);
	return finish(s, JACK, [board]);
}

// Two notes rising from the box while the tune plays.
function notes(): string {
	const s = sheet(7431);
	for (const [x, y] of [[6, 22], [20, 14]] as const) {
		loop(s, ellipse(x, y, 3.2, 2.4, 12), 1.2);
		draw(s, [[x + 3, y], [x + 3, y - 12]], 1.2);
	}
	draw(s, [[9, 10], [23, 2]], 1.6);
	return finish(s, '0 0 28 28');
}

write('pone-front', front());
write('pone-lid', lid());
write('pone-crank', crank());
write('pone-spring', spring());
write('pone-chicken', chicken());
write('pone-sign', sign());
write('pone-notes', notes());
