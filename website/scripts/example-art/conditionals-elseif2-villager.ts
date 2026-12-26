// The villager for the second Conditionals "@else if" round: her yard and speech bubble, her face for each line, and the three things she asks herself about.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { RED, box, finish, onAccent } from './computed-chain-kit.ts';
import { tick } from './conditionals-elseif2-kit.ts';

// 240 x 196: the ground at y 172, her bubble top left, her standing right of centre.
const VIEW = '0 0 240 196';
const GROUND = 172;
const BUBBLE: P[] = [...roundRect(8, 6, 120, 64, 12), [120, 40]];
const DRESS = '#b9d6a3';

function yard(): string {
	const s = sheet(8101);
	draw(s, [[0, GROUND], [240, GROUND + 0.5]], 1.8);
	shade(s, box(0, GROUND + 1.5, 240, 196), 0.6, 4.2);
	for (const x of [12, 52, 96, 236]) draw(s, [[x, GROUND - 1], [x + 2, GROUND - 7], [x + 4, GROUND - 1], [x + 7, GROUND - 6]], 0.8);

	// Her cottage, left: thatch, a round window, a half door.
	const wall: P[] = [[16, GROUND], [16, 112], [92, 112], [92, GROUND]];
	const thatch: P[] = [[8, 114], [54, 80], [100, 114]];
	dab(s, thatch, YELLOW);
	const _roof = onAccent(s, () => {
		loop(s, thatch, 1.5);
		for (let x = 20; x < 92; x += 7) draw(s, [[x, 112], [x + (54 - x) * 0.25, 100]], 0.7);
	});
	loop(s, wall, 1.5);
	loop(s, [[60, GROUND], [60, 134], [82, 134], [82, GROUND]], 1.3);
	draw(s, [[60, 152], [82, 152]], 1.1);
	dot(s, 78, 158, 1.3);
	loop(s, ellipse(36, 136, 9, 9, 18), 1.3);
	draw(s, [[27, 136], [45, 136]], 0.9);
	draw(s, [[36, 127], [36, 145]], 0.9);
	shade(s, [[17, 114], [91, 114], [91, 122], [17, 122]], -0.2, 2.4);
	draw(s, [[66, 92], [66, 78], [74, 78], [74, 98]], 1.2);

	// A fence behind her, the hen's empty coop at the far right.
	for (const x of [112, 132, 222]) draw(s, [[x, GROUND], [x, 128]], 1.3);
	for (const y of [138, 154]) draw(s, [[104, y], [140, y + 0.4]], 1.1);
	const coop: P[] = [[204, GROUND], [204, 144], [240, 144], [240, GROUND]];
	loop(s, coop, 1.3);
	draw(s, [[200, 146], [222, 128], [240, 140]], 1.3);
	loop(s, arc(222, GROUND, 8, 12, 180, 360, 10), 1.1);
	shade(s, [[214, GROUND], ...arc(222, GROUND, 8, 12, 180, 360, 10)], -0.9, 2);
	for (const [x, y] of [[230, 166], [210, 168]] as P[]) loop(s, ellipse(x, y, 2.2, 1.4, 8), 0.7);

	// Her speech bubble, its tail pointing at her.
	draw(s, BUBBLE.slice(0, -1).concat([BUBBLE[0]!]), 1.5);
	draw(s, [[120, 34], [146, 76], [114, 52]], 1.4);
	return finish(s, VIEW, [BUBBLE, [[118, 34], [146, 76], [114, 52]]]);
}

type Mood = 'hello' | 'worried' | 'bored' | 'thanks';

const SKIN = '#f3cfae';
const SCARF = '#9fc6e6';
const HAIR = '#c98d5e';
const HEN = '#efb27a';

// Her, front-on, from her boots to her headscarf; the arms and face change with the mood.
function villager(mood: Mood, seed: number): string {
	const s = sheet(seed);
	const cx = 176;
	const hy = 90;
	const dress: P[] = [[cx - 17, 110], [cx + 17, 110], [cx + 28, 166], [cx - 28, 166]];
	const apron: P[] = [[cx - 12, 124], [cx + 12, 124], [cx + 15, 160], [cx - 15, 160]];
	const face = ellipse(cx, hy, 15, 17, 30);
	const scarf: P[] = [...arc(cx, hy - 2, 18, 20, 180, 360, 16), [cx + 17, hy + 2], [cx + 12, hy - 8], [cx, hy - 12], [cx - 12, hy - 8], [cx - 17, hy + 2]];
	const fringe: P[] = [[cx - 13, hy - 6], [cx - 6, hy - 11], [cx + 6, hy - 11], [cx + 13, hy - 6], [cx + 6, hy - 8], [cx, hy - 6], [cx - 6, hy - 8]];
	const neck: P[] = [[cx - 5, hy + 14], [cx + 5, hy + 14], [cx + 5, 111], [cx - 5, 111]];
	dab(s, dress, DRESS);
	dab(s, neck, SKIN);
	dab(s, face, SKIN);
	dab(s, scarf, SCARF);
	dab(s, fringe, HAIR);
	for (const side of [-1, 1]) dab(s, ellipse(cx + side * 9, hy + 6, 3.6, 2.6, 10), PINK);
	const ink: string[] = [];
	ink.push(onAccent(s, () => {
		loop(s, dress, 1.5);
		shade(s, [[cx + 8, 112], [cx + 17, 110], [cx + 28, 166], [cx + 14, 166]], -0.9, 2.6);
		draw(s, [[cx - 5, 111], [cx, 116], [cx + 5, 111]], 1);
		loop(s, face, 1.5);
		loop(s, scarf, 1.4);
		loop(s, fringe, 1);
		draw(s, [[cx - 5, hy + 16], [cx - 5, 110]], 1.1);
		draw(s, [[cx + 5, hy + 16], [cx + 5, 110]], 1.1);
		// The scarf's knot under her chin, and its dots.
		loop(s, [[cx + 12, hy + 10], [cx + 22, hy + 14], [cx + 18, hy + 20]], 1.1);
		for (const [x, y] of [[cx - 10, hy - 14], [cx, hy - 18], [cx + 10, hy - 14]] as P[]) dot(s, x, y, 1.1);
		features(s, mood, cx, hy);
	}));
	dab(s, apron, '#fbf6ea');
	ink.push(onAccent(s, () => {
		loop(s, apron, 1.2);
		draw(s, [[cx - 12, 124], [cx - 6, 118], [cx + 6, 118], [cx + 12, 124]], 1);
		draw(s, [[cx - 6, 140], [cx + 6, 140]], 0.8);
	}));
	for (const side of [-1, 1]) {
		loop(s, [[cx + side * 6, 166], [cx + side * 14, 166], [cx + side * 15, 172], [cx + side * 4, 172]], 1.3);
		shade(s, [[cx + side * 6, 167], [cx + side * 14, 167], [cx + side * 15, 171], [cx + side * 4, 171]], 0.1, 1.4);
	}

	// The arms, ending in hands.
	const shoulder = (side: number): P => [cx + side * 17, 113];
	const hand = (x: number, y: number) => {
		const palm = ellipse(x, y, 4.2, 4.6, 12);
		dab(s, palm, SKIN);
		ink.push(onAccent(s, () => loop(s, palm, 1.1)));
	};
	if (mood === 'hello') {
		draw(s, [shoulder(-1), [cx - 25, 132], [cx - 21, 148]], 1.5);
		draw(s, [shoulder(1), [cx + 30, 102], [cx + 34, 84]], 1.5);
		hand(cx - 21, 150);
		hand(cx + 35, 80);
		for (const r of [10, 14]) draw(s, arc(cx + 35, 80, r, r, -60, -10, 5), 0.8);
	}
	if (mood === 'worried') {
		draw(s, [shoulder(-1), [cx - 20, 130], [cx - 5, 129]], 1.5);
		draw(s, [shoulder(1), [cx + 20, 130], [cx + 5, 129]], 1.5);
		hand(cx - 3, 129);
		hand(cx + 3, 129);
		const drop: P[] = [[cx + 20, hy - 12], [cx + 17, hy - 4], [cx + 23, hy - 4]];
		dab(s, drop, SCARF);
		ink.push(onAccent(s, () => loop(s, drop, 0.8)));
	}
	if (mood === 'bored') {
		draw(s, [shoulder(-1), [cx - 21, 127], [cx + 13, 125]], 1.5);
		draw(s, [shoulder(1), [cx + 21, 131], [cx - 13, 131]], 1.5);
		hand(cx + 14, 125);
		hand(cx - 14, 131);
	}
	if (mood === 'thanks') {
		draw(s, [shoulder(-1), [cx - 30, 134], [cx - 46, 146]], 1.5);
		draw(s, [shoulder(1), [cx + 8, 138], [cx - 22, 147]], 1.5);
		ink.push(hen(s, cx - 38, 126, 1.3));
		hand(cx - 47, 147);
		hand(cx - 23, 148);
		for (const [x, y] of [[cx - 62, 92], [cx + 24, 70], [cx + 28, 98]] as P[]) heart(s, x, y);
	}
	return finish(s, VIEW, [], ink.join(''));
}

// Her eyes, brows and mouth for each mood, in dark ink on her face.
function features(s: Sheet, mood: Mood, cx: number, hy: number) {
	const ey = hy;
	for (const side of [-1, 1]) {
		const x = cx + side * 6;
		if (mood === 'bored') {
			draw(s, [[x - 3.5, ey - 1], [x + 3.5, ey - 1]], 1.3);
			dot(s, x, ey + 0.8, 1.1);
		} else if (mood === 'thanks') draw(s, arc(x, ey + 1, 3.2, 2.6, 200, 340, 6), 1.3);
		else {
			dot(s, x, ey, 1.6);
			if (mood === 'worried') draw(s, [[x + side * 4, ey - 4], [x - side * 2, ey - 7]], 1.1);
			else draw(s, arc(x, ey - 5, 3.5, 1.6, 200, 340, 6), 0.9);
		}
	}
	const my = hy + 9;
	if (mood === 'hello') draw(s, arc(cx, my - 3, 6, 4, 20, 160, 8), 1.4);
	if (mood === 'thanks') {
		const open: P[] = [...arc(cx, my - 3, 7, 6, 0, 180, 10)];
		dab(s, open, RED);
		loop(s, open, 1.2);
	}
	if (mood === 'worried') draw(s, [[cx - 5, my + 1], [cx - 2, my - 1], [cx + 1, my + 1], [cx + 4, my - 1], [cx + 6, my]], 1.2);
	if (mood === 'bored') draw(s, [[cx - 5, my], [cx + 5, my - 0.5]], 1.4);
	draw(s, [[cx - 0.5, ey + 2], [cx - 2, ey + 6], [cx + 1, ey + 6.5]], 0.9);
}

function heart(s: Sheet, x: number, y: number) {
	const h: P[] = [[x, y + 5], [x - 5, y], ...arc(x - 2.5, y - 1, 2.6, 2.6, 180, 360, 6), ...arc(x + 2.5, y - 1, 2.6, 2.6, 180, 360, 6), [x + 5, y]];
	dab(s, h, PINK);
	loop(s, h, 0.9);
}

// A plump brown hen facing right, centred on (x, y): tail feathers up, a wing, comb, beak and wattle, legs dangling. Returns its dark-ink marks.
function hen(s: Sheet, x: number, y: number, k: number): string {
	const at = (dx: number, dy: number): P => [x + dx * k, y + dy * k];
	const body: P[] = [at(-20, -18), at(-14, -8), at(-6, -5), at(3, -7), at(6, -13), at(6, -19), at(9, -23), at(14, -23), at(17, -20), at(18, -15), at(16, -11), at(16, -4), at(14, 4), at(6, 11), at(-6, 12), at(-14, 8), at(-19, 0), at(-23, -8), at(-25, -15)];
	const comb: P[] = [at(8, -22), at(8, -27), at(11, -25), at(13, -29), at(15, -25), at(17, -27), at(16, -21)];
	const beak: P[] = [at(17.5, -18), at(24, -15.5), at(17.5, -13)];
	const wattle = ellipse(x + 16.5 * k, y - 10 * k, 2 * k, 3 * k, 8);
	for (const dx of [-3, 4]) draw(s, [at(dx, 11), at(dx, 17), at(dx - 3, 19), at(dx, 17), at(dx + 3, 19)], 1);
	dab(s, body, HEN);
	dab(s, comb, RED);
	dab(s, wattle, RED);
	dab(s, beak, YELLOW);
	return onAccent(s, () => {
		loop(s, body, 1.3);
		loop(s, comb, 1);
		loop(s, beak, 1);
		loop(s, wattle, 0.8);
		dot(s, ...at(12.5, -17), 1.3);
		draw(s, [at(-16, -10), at(-22, -14)], 0.9);
		draw(s, [at(-17, -5), at(-23, -8)], 0.9);
		const wing: P[] = [at(-10, -2), at(0, -3), at(7, 1), at(2, 6), at(-4, 5), at(-9, 3)];
		draw(s, wing.concat([wing[0]!]), 1.1);
		for (const dx of [-5, 0]) draw(s, arc(x + dx * k, y + 3.5 * k, 2.4 * k, 1.8 * k, 0, 180, 5), 0.7);
		shade(s, [at(-6, 6), at(6, 9), at(-6, 11), at(-14, 6)], -0.9, 2);
	});
}

// The hen you caught, standing at your feet in front of the fence, looking up at her.
function caught(): string {
	const s = sheet(8181);
	draw(s, [[100, GROUND + 0.5], [146, GROUND + 1]], 0.8);
	return finish(s, VIEW, [], hen(s, 122, 151, 1.1));
}

function iconChicken(): string {
	const s = sheet(8201);
	return finish(s, '0 0 40 40', [], hen(s, 20.5, 24, 0.74));
}

// The quest: a rolled notice with a wax seal.
function iconQuest(): string {
	const s = sheet(8231);
	const paper: P[] = [[8, 6], [30, 6], [30, 32], [8, 32]];
	loop(s, paper, 1.4);
	loop(s, ellipse(8, 6, 3, 2.6, 10), 1.1);
	loop(s, ellipse(30, 32, 3, 2.6, 10), 1.1);
	for (const y of [12, 17, 22]) draw(s, [[12, y], [26, y]], 0.8);
	const seal = ellipse(24, 28, 4.5, 4.5, 12);
	dab(s, seal, RED);
	const ink = onAccent(s, () => loop(s, seal, 1));
	return finish(s, '0 0 40 40', [paper], ink);
}

// Saying hi: a waving hand.
function iconHi(): string {
	const s = sheet(8261);
	const palm: P[] = [[12, 36], [11, 22], [13, 14], [16, 22], [17, 8], [20, 8], [21, 21], [23, 6], [26, 7], [26, 21], [29, 10], [32, 11], [30, 24], [34, 20], [36, 22], [28, 36]];
	dab(s, palm, PINK);
	const ink = onAccent(s, () => loop(s, palm, 1.2));
	for (const r of [6, 10]) draw(s, arc(8, 10, r, r, 200, 260, 5), 0.8);
	return finish(s, '0 0 40 40', [], ink);
}

write('elseif2-villager-farm', yard());
write('elseif2-villager-hello', villager('hello', 8131));
write('elseif2-villager-worried', villager('worried', 8141));
write('elseif2-villager-bored', villager('bored', 8151));
write('elseif2-villager-thanks', villager('thanks', 8161));
write('elseif2-villager-hen', caught());
write('elseif2-villager-chicken', iconChicken());
write('elseif2-villager-quest', iconQuest());
write('elseif2-villager-hi', iconHi());
tick('elseif2-villager', 8291);
