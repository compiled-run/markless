// The level for the Storage "still there after a reload" checkpoint: a hillside run with coins, a checkpoint flag halfway and the goal post, and the runner's frames.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf, wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// The level is 240 x 170 with the ground at y 150. Step k stands at x 12 + 10.2k: the flag at step 10 (x 114), the goal at step 20 (x 216).
const GROUND = 150;
const SKIN = '#a8714d';
const SHIRT = '#7fb0d8';
const HAIR = '#2f221b';

function level(): string {
	const s = sheet(8101);
	const paper: P[][] = [];

	// Far hills and clouds.
	draw(s, [[0, 116], [30, 98], [64, 92], [92, 104], [104, 110]], 1);
	draw(s, [[126, 112], [150, 94], [186, 88], [212, 96]], 1);
	for (const [x, y] of [[78, 20], [168, 16]] as P[]) {
		const cloud = [...arc(x, y, 9, 6, 160, 350, 10), ...arc(x + 12, y - 2, 9, 8, 200, 360, 10), ...arc(x + 22, y + 2, 8, 6, 220, 380, 10)];
		draw(s, cloud, 1.1);
		draw(s, [[x - 9, y + 2], [x + 30, y + 4]], 1);
	}

	// The ground: grass along the top edge, earth hatched below.
		dab(s, [[0, GROUND], [240, GROUND], [240, GROUND + 5], [0, GROUND + 5]], GREEN);
	const grassInk = onAccent(s, () => {
		draw(s, [[0, GROUND], [240, GROUND + 0.5]], 1.8);
		draw(s, [[0, GROUND + 5], [240, GROUND + 5.3]], 1);
	});
	shade(s, [[0, GROUND + 6], [240, GROUND + 6], [240, 170], [0, 170]], 0.6, 4.5);
	for (const x of [6, 52, 92, 150, 196, 236])
		for (const [dx, dy] of [[-2, -5], [0, -7], [2.5, -4.5]]) draw(s, [[x, GROUND], [x + dx, GROUND + dy]], 0.9);
	for (const [x, y] of [[30, 161], [78, 164], [134, 160], [182, 165], [214, 159]] as P[]) loop(s, ellipse(x, y, 2.6, 1.6, 10), 0.8);

	// A bush near the start.
	const bush = [...arc(44, GROUND, 9, 9, 180, 300, 8), ...arc(56, GROUND - 4, 9, 10, 220, 330, 8), ...arc(66, GROUND, 8, 8, 240, 360, 8)];
	draw(s, bush, 1.2);

	// The checkpoint's pole, its foot in the grass.
	const pole: P[] = [[113, 70], [115.4, 70], [115.4, GROUND], [113, GROUND]];
	paper.push(pole);
	loop(s, pole, 1.2);
	loop(s, ellipse(114.2, 67.5, 3, 3, 12), 1.2);
	loop(s, roundRect(109, GROUND - 3, 119, GROUND + 1, 1), 1.1);

	// The goal: a tall post with a chequered flag.
	const post: P[] = [[231, 44], [233.5, 44], [233.5, GROUND], [231, GROUND]];
	paper.push(post);
	loop(s, post, 1.3);
	loop(s, ellipse(232.2, 41.5, 3, 3, 12), 1.2);
	const pennant: P[] = [[218.5, 47], [231, 47], [231, 65], [218.5, 65]];
	paper.push(pennant);
	loop(s, pennant, 1.2);
	for (let row = 0; row < 3; row++)
		for (let col = 0; col < 2; col++)
			if ((row + col) % 2 === 0) shade(s, box(218.5 + col * 6.25, 47 + row * 6, 224.75 + col * 6.25, 53 + row * 6), -0.9, 1.1);
	loop(s, roundRect(226, GROUND - 3, 238, GROUND + 1, 1), 1.1);

	return finish(s, '0 0 240 170', paper, grassInk);
}

// The checkpoint's flag, 28 x 16, on two frames: still white at the foot, then coloured at the top once touched.
function flag(): string {
	const s = sheet(8201);
	const ink: string[] = [];
	for (const [k, colour] of [[0, ''], [1, RED]] as const) {
		const ox = k * 28;
		const cloth: P[] = [[ox + 1, 2], [ox + 26, 5], [ox + 21, 8], [ox + 26, 12], [ox + 1, 14]];
		if (!colour) {
			loop(s, cloth, 1.2);
			draw(s, [[ox + 8, 6], [ox + 16, 7]], 0.7);
			continue;
		}
		dab(s, cloth, colour);
		ink.push(onAccent(s, () => {
			loop(s, cloth, 1.2);
			loop(s, ellipse(ox + 11, 8, 3, 3, 10), 0.9);
			dot(s, ox + 11, 8, 0.9);
		}));
	}
	return finish(s, '0 0 56 16', [[[1, 2], [26, 5], [21, 8], [26, 12], [1, 14]]], ink.join(''));
}

// A coin, 12 x 12, standing on its edge a little turned, with the slot down its middle.
function coin(): string {
	const s = sheet(8301);
	const face = ellipse(6, 6, 4.4, 5.6, 22);
	dab(s, face, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, face, 1.2);
		draw(s, [[6, 3], [6, 9]], 1.1);
		draw(s, arc(6.6, 6, 4.4, 5.6, -70, 70, 8), 0.6);
	});
	return finish(s, '0 0 12 12', [], marks);
}

type Frame = 'stand' | 'stride' | 'pass' | 'cheer';

interface Pose {
	lean: number;
	near: { arm: P[]; leg: P[] };
	far: { arm: P[]; leg: P[] };
	swing: number;
}

// Shoulder at (38, 42), hip at (38, 66), feet on y 88; the near side is drawn over her shirt, the far side under it.
const POSES: Record<Frame, Pose> = {
	stand: {
		lean: 0,
		near: { arm: [[39, 43], [41, 53], [42, 61]], leg: [[40, 66], [41, 77], [41, 86]] },
		far: { arm: [[36, 43], [33, 53], [32, 60]], leg: [[36, 66], [35, 77], [34, 86]] },
		swing: 0,
	},
	stride: {
		lean: 3,
		near: { arm: [[39, 43], [30, 50], [24, 45]], leg: [[40, 66], [50, 73], [53, 85]] },
		far: { arm: [[38, 43], [48, 50], [55, 45]], leg: [[36, 66], [28, 75], [17, 78]] },
		swing: 1,
	},
	pass: {
		lean: 2,
		near: { arm: [[39, 43], [47, 51], [53, 47]], leg: [[39, 66], [45, 76], [41, 86]] },
		far: { arm: [[37, 43], [30, 51], [26, 47]], leg: [[37, 66], [33, 76], [27, 82]] },
		swing: 0.6,
	},
	cheer: {
		lean: 0,
		near: { arm: [[41, 43], [53, 35], [61, 22]], leg: [[40, 66], [42, 77], [43, 86]] },
		far: { arm: [[35, 43], [25, 35], [17, 23]], leg: [[36, 66], [34, 77], [32, 86]] },
		swing: 0,
	},
};

const end = (points: P[]): P => points[points.length - 1] ?? [0, 0];

// Her shoe, toe to the right, filled dark in both themes.
const shoe = ([x, y]: P): P[] => roundRect(x - 3.5, y - 3, x + 5.5, y + 2, 1.5);

const inner = (svg: string) => svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));

// The runner, side on and facing right, on four frames of 70 x 90 with her feet on the bottom edge: standing, two running frames, and arms up at the goal. Box braids gathered high, a red scarf, a blue shirt.
function runner(): string {
	const back = sheet(8401);
	const front = sheet(8411);
	const marks: string[] = [];
	const solid: string[] = [];
	const frames: Frame[] = ['stand', 'stride', 'pass', 'cheer'];
	frames.forEach((frame, k) => {
		const pose = POSES[frame];
		const ox = k * 70;
		const at = ([x, y]: P): P => [ox + x, y];
		const all = (points: P[]) => points.map(at);
		const lean = pose.lean;
		const hx = 39 + lean;

		// The far arm and leg, under her shirt.
		draw(back, all(pose.far.leg), 3.2);
		draw(back, all(pose.far.arm), 2.6);
		solid.push(pathFill(all(shoe(end(pose.far.leg)))));
		dab(back, ellipse(ox + end(pose.far.arm)[0], end(pose.far.arm)[1], 2.6, 2.6, 10), SKIN);

		const shirt: P[] = all([[30 + lean, 40], [46 + lean, 40], [47, 52], [45, 63], [31, 63], [30, 52]]);
		const shorts: P[] = all([[31, 62], [45, 62], [45.5, 69], [30.5, 69]]);
		const head = ellipse(ox + hx, 22, 12.5, 13.5, 28);
		const scarf: P[] = all([[29 + lean, 34], [48 + lean, 34], [48 + lean, 40], [29 + lean, 40]]);
		const tail: P[] = pose.swing
			? all([[30 + lean, 35], [16, 31 + pose.swing * 2], [9, 36], [14, 40], [30 + lean, 40]])
			: all([[30, 36], [25, 48], [29, 51], [33, 40]]);
		for (const [shape, colour] of [[shirt, SHIRT], [head, SKIN], [tail, RED], [scarf, RED]] as const)
			front.wash += `<path fill="${colour}" d="${wash(shape, front.seed++, 0.4, 0.8)}"/>`;
		solid.push(pathFill(shorts));
		marks.push(onAccent(front, () => {
			loop(front, shirt, 1.3);
			loop(front, head, 1.4);
			loop(front, tail, 1);
			loop(front, scarf, 1.1);
			dot(front, ox + hx + 6.5, 20, 1.4);
			draw(front, frame === 'cheer' ? arc(ox + hx + 6, 27, 3.5, 2.6, 10, 160, 6) : [[ox + hx + 4.5, 28.5], [ox + hx + 8, 28]], 1.1);
			draw(front, [[ox + hx + 12, 19], [ox + hx + 14.5, 23], [ox + hx + 12, 24]], 1);
		}));

		// The near arm and leg, over her shirt.
		draw(front, all(pose.near.leg), 3.2);
		draw(front, all(pose.near.arm), 2.6);
		solid.push(pathFill(all(shoe(end(pose.near.leg)))));
		marks.push(`<path fill="${SKIN}" d="${pathOf(ellipse(ox + end(pose.near.arm)[0], end(pose.near.arm)[1], 2.6, 2.6, 10), true)}"/>`);

		// Box braids: a cap over the crown, gathered high at the back with a tie, swinging behind her.
		const cap = [...arc(ox + hx, 22, 13.2, 14.2, 150, 300, 14), [ox + hx + 4, 11] as P, [ox + hx - 4, 16] as P, [ox + hx - 9, 26] as P];
		solid.push(pathFill(cap));
		const tie: P = [ox + hx - 11, 11];
		const parts = sheet(8490 + k);
		for (const [fx, fy] of [[hx + 9, 12], [hx + 5, 10], [hx + 1, 10.5]] as P[]) draw(parts, [[ox + fx, fy], [tie[0] + 2, tie[1] + 1]], 0.6);
		for (let i = 0; i < 6; i++) {
			const drop = 32 - pose.swing * 12;
			const spread = (i - 2.5) * 3;
			const tip: P = [tie[0] - 4 - pose.swing * 26 + spread * (1 - pose.swing) * 0.6, tie[1] + drop + spread * pose.swing];
			const braid: P[] = [tie, [tie[0] - 3 - pose.swing * 8 + spread * 0.3, tie[1] + 9 + spread * 0.3], [(tie[0] + tip[0]) / 2 - 2, (tie[1] + tip[1]) / 2 + 3], tip];
			const hair = sheet(8450 + k * 10 + i);
			draw(hair, braid, 2.1);
			solid.push(`<path d="${hair.ink}"/>`);
			for (let t = 0.35; t < 0.95; t += 0.2) {
				const [bx, by] = [tie[0] + (tip[0] - tie[0]) * t, tie[1] + (tip[1] - tie[1]) * t];
				draw(parts, [[bx - 1, by - 0.6], [bx + 1, by + 0.6]], 0.45);
			}
		}
		solid.push(`<path class="p" d="${parts.ink}"/>`);
		marks.push(`<path fill="${YELLOW}" d="${pathOf(ellipse(tie[0], tie[1], 2.4, 2.4, 10), true)}"/>`);
	});
	const body = finish(front, '0 0 280 90', [], marks.join(''));
	const under = finish(back, '0 0 280 90', []);
	const hairAndShoes = `<g fill="${HAIR}">${solid.join('')}</g>`;
	return under.replace('</svg>', `${inner(body)}${hairAndShoes}</svg>`);
}

const pathFill = (points: P[]) => `<path d="${pathOf(points, true)}"/>`;

// The arrow button's face, 24 x 24.
function arrow(): string {
	const s = sheet(8501);
	const head: P[] = [[7, 5], [19, 12], [7, 19]];
	dab(s, head, PINK);
	const marks = onAccent(s, () => loop(s, head, 1.6));
	return finish(s, '0 0 24 24', [], marks);
}

write('sg-checkpoint-level', level());
write('sg-checkpoint-flag', flag());
write('sg-checkpoint-coin', coin());
write('sg-checkpoint-runner', runner());
write('sg-checkpoint-arrow', arrow());
