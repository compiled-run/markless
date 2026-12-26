// Will the sofa fit, for the Elements "read its real size" take: the hall wall with the doorway, the room through it, two movers in three poses, and a sofa stood on its end in slices that stretch.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 240. The hall floor is y 228. The doorway's opening is x 88 to 152, y 70 to 228. The sofa stands on its end, x 94 to 146.
const FLOOR = 228;
const OPEN = { x0: 88, x1: 152, y0: 70 };
const SOFA = { x0: 94, x1: 146 };
const CARD = '#d8b27a';

// A strip of width `w` along a path, as one closed outline: for arms and legs.
function band(points: P[], w: number): P[] {
	const side = (sign: number) =>
		points.map(([x, y], i): P => {
			const [ax, ay] = points[Math.max(0, i - 1)]!;
			const [bx, by] = points[Math.min(points.length - 1, i + 1)]!;
			const len = Math.hypot(bx - ax, by - ay) || 1;
			return [x + (sign * (ay - by) * w) / 2 / len, y + (sign * (bx - ax) * w) / 2 / len];
		});
	return [...side(1), ...side(-1).reverse()];
}

function wall(): string {
	const s = sheet(5101);
	let marks = '';
	const opening = box(OPEN.x0, OPEN.y0, OPEN.x1, FLOOR);

	// Ceiling cornice, the skirting either side of the door, the floor line and boards.
	draw(s, [[2, 9], [238, 9.4]], 1.3);
	draw(s, [[2, 13], [238, 13.2]], 0.7);
	for (const [a, b] of [[2, 78], [162, 238]] as const) {
		draw(s, [[a, FLOOR - 9], [b, FLOOR - 9.2]], 1);
		shade(s, box(a, FLOOR - 9, b, FLOOR), -0.9, 3.4);
	}
	draw(s, [[2, FLOOR], [OPEN.x0, FLOOR]], 1.5);
	draw(s, [[OPEN.x1, FLOOR], [238, FLOOR]], 1.5);
	draw(s, [[OPEN.x0, FLOOR], [OPEN.x1, FLOOR]], 1.1);
	draw(s, [[2, 235], [238, 234.6]], 0.6);
	for (const x of [30, 104, 170, 222]) draw(s, [[x, FLOOR + 1], [x - 1, 234.5]], 0.5);
	for (const x of [64, 138, 200]) draw(s, [[x, 235], [x - 1, 239]], 0.5);

	// The pale patch where a picture hung, and its nail.
	const patch = roundRect(18, 26, 58, 60, 1.5);
	for (let i = 0; i < patch.length; i += 2) draw(s, [patch[i]!, patch[(i + 1) % patch.length]!], 0.6);
	draw(s, [[38, 22], [30, 26]], 0.5);
	draw(s, [[38, 22], [46, 26]], 0.5);
	dot(s, 38, 22, 1.3);

	// The door frame: architrave round the opening.
	const trim: P[] = [[80, FLOOR], [80, 62], [160, 62], [160, FLOOR], [OPEN.x1, FLOOR], [OPEN.x1, OPEN.y0], [OPEN.x0, OPEN.y0], [OPEN.x0, FLOOR]];
	loop(s, trim, 1.6);
	draw(s, [[83, FLOOR], [83, 65], [157, 65], [157, FLOOR]], 0.7);
	shade(s, [[OPEN.x1, OPEN.y0], [160, 62], [160, FLOOR], [OPEN.x1, FLOOR]], -0.9, 2.6);

	// Movers' foam guards clipped round both sides of the frame, quilted.
	for (const [a, b] of [[78, 91], [149, 162]] as const) {
		const pad = roundRect(a, 92, b, FLOOR - 1, 3);
		dab(s, pad, BLUE);
		marks += onAccent(s, () => {
			loop(s, pad, 1.3);
			for (let y = 104; y < FLOOR - 6; y += 13) {
				draw(s, [[a + 1, y], [b - 1, y + 6]], 0.6);
				draw(s, [[a + 1, y + 6], [b - 1, y]], 0.6);
			}
		});
	}

	// Two packed boxes on the left: this way up, and fragile.
	const low = box(3, 190, 41, FLOOR);
	const high = box(7, 160, 37, 190);
	for (const side of [low, high]) dab(s, side, CARD);
	marks += onAccent(s, () => {
		loop(s, low, 1.5);
		loop(s, high, 1.5);
		draw(s, [[3, 196], [41, 196]], 0.8);
		draw(s, [[7, 165], [37, 165]], 0.8);
		for (const x of [16, 27]) {
			draw(s, [[x, 222], [x, 204]], 1.1);
			draw(s, [[x - 3.5, 208], [x, 203], [x + 3.5, 208]], 1.1);
		}
		const glass: P[] = [[16, 168], [28, 168], [27, 174], [22, 177], [17, 174]];
		loop(s, glass, 1);
		draw(s, [[22, 177], [22, 183]], 1);
		draw(s, [[18, 184], [26, 184]], 1);
		draw(s, [[22, 168], [20, 172], [23, 175]], 0.6);
	});

	// A rolled rug leaning in the corner, taped in two places.
	const rug: P[] = [[211, FLOOR], [221, 98], [233, 99], [224, FLOOR]];
	dab(s, rug, '#c98f9a');
	marks += onAccent(s, () => {
		loop(s, rug, 1.4);
		loop(s, ellipse(227, 98.5, 6, 2.4, 14), 1.1);
		draw(s, arc(227, 98.5, 2.8, 1.1, 0, 360, 10), 0.8);
		for (const y of [140, 190]) {
			const t = (FLOOR - y) / (FLOOR - 98);
			const l = 211 + 10 * t;
			draw(s, [[l, y], [l + 13, y + 0.5]], 2.2);
		}
		shade(s, [[219, FLOOR], [228, 99], [233, 99], [224, FLOOR]], -0.9, 2.4);
	});

	const wallArea = [box(0, 0, 240, FLOOR), opening];
	const floor = box(0, FLOOR, 240, 240);
	return finish(s, '0 0 240 240', [...wallArea, floor], marks);
}

function room(): string {
	const s = sheet(5201);
	let marks = '';
	const opening = box(OPEN.x0 - 2, OPEN.y0 - 2, OPEN.x1 + 2, FLOOR + 1);

	// Back wall, floor line further back, and the boards running to the threshold.
	const back = 206;
	draw(s, [[OPEN.x0, back], [OPEN.x1, back]], 1.2);
	for (const x of [100, 120, 140]) draw(s, [[x + (x - 120) * 0.1, back + 1], [x + (x - 120) * 0.35, FLOOR]], 0.6);

	// A window on the back wall with the evening outside.
	const pane = box(108, 108, 140, 150);
	dab(s, pane, YELLOW);
	marks += onAccent(s, () => {
		loop(s, pane, 1.3);
		draw(s, [[124, 108], [124, 150]], 1);
		draw(s, [[108, 129], [140, 129]], 1);
	});
	draw(s, [[104, 152], [144, 152]], 1.3);

	// The door itself, swung open against the left of the room.
	const leaf: P[] = [[OPEN.x0, OPEN.y0], [101, 80], [101, 214], [OPEN.x0, FLOOR]];
	loop(s, leaf, 1.4);
	dot(s, 98, 150, 1.4);

	// The room is unlit: dense hatching everywhere but the window.
	shade(s, [[101, 72], [OPEN.x1, 72], [OPEN.x1, 106], [101, 106]], -0.9, 2);
	shade(s, [[101, 106], [106, 106], [106, back], [101, back]], -0.9, 2);
	shade(s, [[142, 106], [OPEN.x1, 106], [OPEN.x1, back], [142, back]], -0.9, 2);
	shade(s, [[106, 154], [142, 154], [142, back], [106, back]], -0.9, 2);
	shade(s, [[101, back], [OPEN.x1, back], [OPEN.x1, FLOOR], [101, FLOOR]], 0.9, 2.6);
	shade(s, leaf, 0.5, 3.4);

	return finish(s, '0 0 240 240', [opening], marks);
}

type Pose = 'hold' | 'cheer' | 'strain';

interface Look {
	skin: string;
	hair: string;
	/** +1 when the sofa is to the right. */
	toward: 1 | -1;
	cx: number;
	who: 'her' | 'him';
}

const ADA: Look = { skin: '#8a5a3c', hair: '#2f231c', toward: 1, cx: 60, who: 'her' };
const TOMAS: Look = { skin: '#f0c7a2', hair: '#7a5236', toward: -1, cx: 180, who: 'him' };

function mover(s: Sheet, look: Look, pose: Pose, dx: number): string {
	const { skin, hair, toward, who } = look;
	const cx = look.cx + dx;
	const edge = (toward > 0 ? SOFA.x0 : SOFA.x1) + dx;
	const out = -toward;
	let marks = '';
	const headY = 106;

	// Arms first, so the shirt covers the shoulders.
	const shoulder = (side: number): P => [cx + side * 14, 128];
	const arms: P[][] =
		pose === 'hold'
			? [
					[shoulder(toward), [cx + toward * 22, 150], [edge - toward * 2, 164]],
					[shoulder(out), [cx + out * 19, 152], [cx + out * 18, 174]],
				]
			: pose === 'cheer'
				? [
						[shoulder(toward), [cx + toward * 23, 110], [cx + toward * 22, 88]],
						[shoulder(out), [cx + out * 23, 110], [cx + out * 22, 88]],
					]
				: [
						[shoulder(toward), [cx + toward * 22, 146], [edge - toward * 2, 160]],
						[shoulder(out), [cx + toward * 2, 138], [edge - toward * 2, 136]],
					];
	const hands = arms.map((arm) => arm[arm.length - 1]!);
	for (const arm of arms) {
		const skinPart = band(arm.slice(1), 6);
		const sleeve = band([arm[0]!, [(arm[0]![0] + arm[1]![0]) / 2, (arm[0]![1] + arm[1]![1]) / 2]], 9);
		dab(s, skinPart, skin);
		dab(s, sleeve, BLUE);
		marks += onAccent(s, () => {
			loop(s, skinPart, 1.1);
			loop(s, sleeve, 1.2);
		});
	}

	// Legs in work trousers, boots flat on the floor.
	for (const side of [-1, 1]) {
		const leg: P[] = [[cx + side * 2, 176], [cx + side * 13, 176], [cx + side * 12, FLOOR - 5], [cx + side * 3, FLOOR - 5]];
		loop(s, leg, 1.3);
		shade(s, leg, side * 0.9, 2.6);
		const boot: P[] = [[cx + side * 2, FLOOR - 6], [cx + side * 13, FLOOR - 6], [cx + side * 16, FLOOR - 2], [cx + side * 16, FLOOR], [cx + side * 2, FLOOR]];
		loop(s, boot, 1.3);
		shade(s, boot, -0.9, 1.6);
	}

	// The crew's polo shirt, with the little house badge.
	const shirt: P[] = [[cx - 14, 124], [cx - 6, 120], [cx + 6, 120], [cx + 14, 124], [cx + 14, 178], [cx - 14, 178]];
	dab(s, shirt, BLUE);
	const neck: P[] = [[cx - 4, 114], [cx + 4, 114], [cx + 4, 122], [cx - 4, 122]];
	const face = ellipse(cx, headY, 11, 13, 30);
	dab(s, neck, skin);
	dab(s, face, skin);
	marks += onAccent(s, () => {
		loop(s, shirt, 1.5);
		draw(s, [[cx - 5, 120.5], [cx, 128], [cx + 5, 120.5]], 1.1);
		draw(s, [[cx, 128], [cx, 134]], 0.8);
		draw(s, [[cx - 14, 170], [cx + 14, 170]], 1);
		const badge: P[] = [[cx + 4, 140], [cx + 8, 136], [cx + 12, 140], [cx + 11, 140], [cx + 11, 144], [cx + 5, 144], [cx + 5, 140]];
		loop(s, badge, 0.8);
		draw(s, [[cx - 4, 114], [cx - 4, 121]], 1.1);
		draw(s, [[cx + 4, 114], [cx + 4, 121]], 1.1);
		loop(s, face, 1.5);
		for (const side of [-1, 1]) draw(s, arc(cx + side * 11, headY + 1, 2.6, 4, side < 0 ? 90 : -90, side < 0 ? 270 : 90, 8), 1);
		draw(s, [[cx, headY], [cx - 1.6, headY + 5], [cx + 1, headY + 5.5]], 0.9);
		if (pose === 'strain') {
			for (const side of [-1, 1]) draw(s, [[cx + side * 7, headY - 7], [cx + side * 2, headY - 4.5]], 1.1);
			draw(s, [[cx - 4, headY + 9], [cx + 4, headY + 9]], 1.1);
			draw(s, [[cx - 4, headY + 9], [cx - 4, headY + 10.6], [cx + 4, headY + 10.6], [cx + 4, headY + 9]], 0.8);
			for (const x of [-2, 0, 2]) draw(s, [[cx + x, headY + 9], [cx + x, headY + 10.6]], 0.5);
		} else if (pose === 'cheer') {
			draw(s, arc(cx, headY + 6, 5, 4.4, 10, 170, 8), 1.2);
			draw(s, [[cx - 4.9, headY + 6.8], [cx + 4.9, headY + 6.8]], 0.8);
		} else {
			draw(s, arc(cx, headY + 5.5, 4, 3, 20, 160, 8), 1.1);
		}
		for (const side of [-1, 1]) {
			if (pose === 'strain') draw(s, [[cx + side * 6, headY - 1.5], [cx + side * 2.5, headY - 0.5]], 1.2);
			else dot(s, cx + side * 4.5, headY - 1, 1.3);
		}
	});

	// Hair: her braids drawn back into a bun; his short hair under a crew cap.
	if (who === 'her') {
		const cap = [...arc(cx, headY - 1, 12.2, 14.4, 180, 360, 18), [cx + 11, headY - 4] as P, [cx - 11, headY - 4] as P];
		const bun = ellipse(cx, headY - 17, 7, 5.5, 18);
		dab(s, cap, hair);
		dab(s, bun, hair);
		loop(s, cap, 1.4);
		loop(s, bun, 1.3);
		marks += onAccent(s, () => {
			for (const x of [-7, -3.5, 0, 3.5, 7]) draw(s, [[cx + x * 1.2, headY - 4.5], [cx + x * 0.7, headY - 10], [cx + x * 0.3, headY - 14]], 0.7);
			draw(s, arc(cx, headY - 17, 4, 3, 200, 340, 8), 0.6);
		});
		for (const side of [-1, 1]) loop(s, ellipse(cx + side * 11.5, headY + 6, 1.6, 2.2, 10), 0.8);
	} else {
		const crown = [...arc(cx, headY - 2, 12, 13.5, 185, 355, 16), [cx + 12, headY - 5] as P, [cx - 12, headY - 5] as P];
		dab(s, crown, BLUE);
		marks += onAccent(s, () => {
			loop(s, crown, 1.4);
			draw(s, [[cx - 13, headY - 5.5], [cx + 13, headY - 5.5]], 1.3);
			draw(s, [[cx - 13, headY - 5.5], [cx - 6, headY - 2.5], [cx + 6, headY - 2.5], [cx + 13, headY - 5.5]], 1.1);
			dot(s, cx, headY - 15.2, 1.2);
		});
		dab(s, [[cx - 11, headY - 4], [cx - 11, headY + 2], [cx - 9.5, headY - 4]], hair);
		dab(s, [[cx + 11, headY - 4], [cx + 11, headY + 2], [cx + 9.5, headY - 4]], hair);
		// Stubble along his jaw.
		marks += onAccent(s, () => {
			for (let a = 25; a <= 155; a += 13) {
				const r = (a * Math.PI) / 180;
				dot(s, cx + Math.cos(r) * 8.5, headY + 2 + Math.sin(r) * 9, 0.45);
			}
		});
	}

	// Yellow work gloves on both hands.
	for (const [x, y] of hands) {
		const glove = ellipse(x, y, 4.2, 4.6, 14);
		dab(s, glove, YELLOW);
		marks += onAccent(s, () => {
			loop(s, glove, 1.1);
			draw(s, [[x - 3.4, y + 2.4], [x + 3.4, y + 2.4]], 0.7);
		});
	}

	// Sweat when the sofa won't go.
	if (pose === 'strain')
		for (const [x, y] of [[cx + out * 15, headY - 12], [cx + out * 18, headY - 2]] as P[]) {
			const drop: P[] = [[x, y - 4], [x + 2.2, y + 0.5], [x, y + 2.6], [x - 2.2, y + 0.5]];
			dab(s, drop, BLUE);
			marks += onAccent(s, () => loop(s, drop, 0.9));
		}

	return marks;
}

function movers(): string {
	const s = sheet(5301);
	let marks = '';
	(['hold', 'cheer', 'strain'] as const).forEach((pose, i) => {
		marks += mover(s, ADA, pose, i * 240);
		marks += mover(s, TOMAS, pose, i * 240);
	});
	return finish(s, '0 0 720 240', [], marks);
}

// The sofa stood on one arm. Across: the back cushions on the left, the seat on the right, the feet sticking out past the base.
const W = 52;

function seat(): string {
	const s = sheet(5401);
	const tile = 44;
	dab(s, box(0.5, -1, 47.5, tile + 1), GREEN);
	const back = roundRect(4, 2, 21.5, tile - 2, 6);
	const cushion = roundRect(23, 3, 40, tile - 3, 4.5);
	const marks = onAccent(s, () => {
		draw(s, [[2, -1], [2, tile + 1]], 1.7);
		draw(s, [[47, -1], [47, tile + 1]], 1.7);
		draw(s, [[42, -1], [42, tile + 1]], 1);
		loop(s, back, 1.3);
		loop(s, cushion, 1.3);
		draw(s, [[38, 6], [38, tile - 6]], 0.6);
		draw(s, arc(12.5, tile / 2, 4, 9, 100, 260, 8), 0.6);
		shade(s, [[4, 4], [8, 3], [8, tile - 3], [4, tile - 4]], -0.9, 1.7);
		shade(s, [[42, -1], [47, -1], [47, tile + 1], [42, tile + 1]], -0.9, 1.2);
	});
	return finish(s, `0 0 ${W} ${tile}`, [], marks).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// One arm end; `top` is the end the reader stretches, the other rests on the floor. Each has two turned wooden feet.
function end(top: boolean): string {
	const s = sheet(top ? 5501 : 5511);
	const h = 20;
	const flip = (p: P[]): P[] => (top ? p : p.map(([x, y]): P => [x, h - y]));
	const arm = flip([[2, h + 1], [2, 6], [6, 1.5], [43, 1.5], [47, 6], [47, h + 1]]);
	dab(s, arm, GREEN);
	let marks = onAccent(s, () => {
		draw(s, arm, 1.7);
		loop(s, flip(ellipse(12, 9.5, 7, 6, 18)), 1.1);
		draw(s, flip(arc(12, 9.5, 3, 2.6, 0, 300, 10)), 0.8);
		draw(s, flip([[19, 5], [42, 5]]), 0.7);
		draw(s, flip([[4, h], [4, 15], [44, 15], [44, h]]), 0.9);
		shade(s, flip([[42, 15], [47, 15], [47, h], [42, h]]), -0.9, 1.2);
	});
	for (const y of [6, 13]) {
		const foot = flip([[47, y - 2.6], [51.5, y - 1.8], [51.5, y + 1.8], [47, y + 2.6]]);
		dab(s, foot, CARD);
		marks += onAccent(s, () => loop(s, foot, 1));
	}
	return finish(s, `0 0 ${W} ${h}`, [], marks);
}

// The grip the reader drags: a round tab with an arrow each way.
function grip(): string {
	const s = sheet(5601);
	const ring = ellipse(20, 20, 17, 17, 40);
	loop(s, ring, 1.8);
	draw(s, [[20, 10], [20, 30]], 1.7);
	draw(s, [[14, 15.5], [20, 9], [26, 15.5]], 1.7);
	draw(s, [[14, 24.5], [20, 31], [26, 24.5]], 1.7);
	return finish(s, '0 0 40 40', [ring]);
}

write('el-sofa-wall', wall());
write('el-sofa-room', room());
write('el-sofa-movers', movers());
write('el-sofa-seat', seat());
write('el-sofa-top', end(true));
write('el-sofa-foot', end(false));
write('el-sofa-grip', grip());
