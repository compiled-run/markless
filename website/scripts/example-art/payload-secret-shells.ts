// The shell game for The payload "everything in state is in the page": a street dealer behind a cardboard box, three cups, a ball, and the dealer's four faces.
// Run from website/: node --experimental-strip-types scripts/example-art/payload-secret-shells.ts
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const WALL = '#9ec29a';
const BRICK = '#86ad83';
const PAVEMENT = '#b8b1a6';
const CARD = '#d9b07c';
const SKIN = '#e8b98f';
const VEST = '#8a7fa8';
const SHIRT = '#f4f1ea';
const CAP = '#9c8a6e';

// The street, 240 x 296: a painted brick wall edge to edge, a lamp, the pavement at y 236 and the box from y 166 down. Same colours in both themes.
function street(): string {
	const s = sheet(8101);
	s.wash += `<path fill="${WALL}" d="M0 0H240V237H0Z"/><path fill="${PAVEMENT}" d="M0 236H240V296H0Z"/>`;
	const marks = onAccent(s, () => {
		for (let row = 0; row < 19; row++) {
			const y = -3 + row * 13;
			for (let col = -1; col < 9; col++) {
				const x = col * 30 + (row % 2) * 15;
				if (x < -30 || x > 240) continue;
				const behindBox = x + 29 > 18 && x + 1 < 222;
				const [x0, x1, y1] = [Math.max(0, x + 1), Math.min(240, x + 29), Math.min(behindBox ? 166 : 236, y + 12)];
				if (x1 - x0 < 2 || y1 <= Math.max(0, y + 1)) continue;
				const brick = box(x0, Math.max(0, y + 1), x1, y1);
				if ((row * 7 + col * 3) % 4 === 0) dab(s, brick, BRICK);
				if (y + 12 < (behindBox ? 166 : 236)) draw(s, [[x0, y + 12], [x1, y + 12]], 0.6);
				if (x + 29 < 240) draw(s, [[x1, Math.max(0, y + 1)], [x1, y1]], 0.6);
			}
		}
		// The lamp on the left, its light pooled on the pavement.
		draw(s, [[16, 236], [16, 40]], 2);
		draw(s, [[16, 40], [30, 30]], 1.6);
		const lamp: P[] = [[24, 30], [40, 30], [36, 40], [28, 40]];
		dab(s, ellipse(32, 46, 14, 9, 16), YELLOW);
		dab(s, lamp, YELLOW);
		loop(s, lamp, 1.3);
		// The box the game is played on.
		const top: P[] = [[22, 166], [218, 166], [222, 178], [18, 178]];
		const front = box(18, 178, 222, 244);
		s.wash += `<path fill="${CARD}" d="${pathOf(front, true)}"/><path fill="#e6c597" d="${pathOf(top, true)}"/>`;
		loop(s, front, 1.6);
		loop(s, top, 1.4);
		const tape = box(108, 178, 132, 244);
		dab(s, tape, '#c99a5e');
		draw(s, [[108, 178], [108, 244]], 0.8);
		draw(s, [[132, 178], [132, 244]], 0.8);
		shade(s, box(20, 214, 220, 243), 0.6, 3.4);
		for (const [x, y] of [[40, 196], [176, 202], [58, 222]] as P[]) draw(s, [[x, y], [x + 12, y + 1]], 0.7);
		draw(s, [[0, 236], [18, 236]], 1.4);
		draw(s, [[222, 236], [240, 236]], 1.4);
		for (const x of [40, 120, 200]) draw(s, [[x, 244], [x - 14, 296]], 0.9);
		draw(s, [[0, 268], [240, 268]], 0.7);
	});
	return finish(s, '0 0 240 296', [], marks);
}

// The dealer from the waist up, 120 x 140, standing behind the box; his face is drawn separately.
function dealer(): string {
	const s = sheet(8201);
	const marks = onAccent(s, () => {
		const shirt: P[] = [[24, 134], [24, 64], [40, 54], [80, 54], [96, 64], [96, 134]];
		const vestL: P[] = [[24, 70], [40, 56], [54, 58], [58, 112], [56, 134], [24, 134]];
		const vestR: P[] = [[96, 70], [80, 56], [66, 58], [62, 112], [64, 134], [96, 134]];
		dab(s, shirt, SHIRT);
		dab(s, vestL, VEST);
		dab(s, vestR, VEST);
		loop(s, shirt, 1.6);
		loop(s, vestL, 1.2);
		loop(s, vestR, 1.2);
		for (const y of [86, 104, 122]) dot(s, 58, y, 1.2);
		for (let x = 30; x < 56; x += 7) draw(s, [[x, 74 + (x - 30) * 0.2], [x, 133]], 0.5);
		for (let x = 68; x < 94; x += 7) draw(s, [[x, 74 + (94 - x) * 0.2], [x, 133]], 0.5);
		// A neck, a loose tie, and sleeves rolled up on arms that hang down behind the box.
		const neck = box(52, 42, 68, 58);
		dab(s, neck, SKIN);
		loop(s, neck, 1.1);
		const tie: P[] = [[56, 58], [64, 58], [62, 64], [66, 92], [60, 98], [56, 92], [58, 64]];
		dab(s, tie, RED);
		loop(s, tie, 1);
		for (const side of [-1, 1]) {
			const cx = 60 + side * 42;
			const arm: P[] = [[cx - 8 * side, 66], [cx + 6 * side, 76], [cx + 8 * side, 134], [cx - 6 * side, 134]];
			dab(s, arm, SKIN);
			loop(s, arm, 1.2);
			const cuff = [[cx - 8 * side, 66], [cx + 6 * side, 76], [cx + 7 * side, 90], [cx - 6 * side, 84]] as P[];
			dab(s, cuff, SHIRT);
			loop(s, cuff, 1.1);
		}
	});
	return finish(s, '0 0 120 140', [], marks);
}

// The dealer's head, 64 x 70, four frames: sly, smug, shocked and sweating.
type Mood = 'sly' | 'smug' | 'shocked' | 'sweating';

function faces(): string {
	const s = sheet(8301);
	const marks = onAccent(s, () => {
		for (const [i, mood] of (['sly', 'smug', 'shocked', 'sweating'] as Mood[]).entries()) {
			const x0 = i * 64;
			const head = ellipse(x0 + 32, 40, 20, 24, 24);
			dab(s, head, SKIN);
			loop(s, head, 1.6);
			for (const side of [-1, 1]) {
				const ear = ellipse(x0 + 32 + side * 21, 42, 4, 6, 10);
				dab(s, ear, SKIN);
				loop(s, ear, 1);
			}
			// A flat cap pulled low.
			const cap: P[] = [[x0 + 10, 30], [x0 + 12, 18], [x0 + 26, 10], [x0 + 46, 12], [x0 + 54, 22], [x0 + 60, 28], [x0 + 52, 31], [x0 + 30, 29]];
			dab(s, cap, CAP);
			loop(s, cap, 1.4);
			draw(s, [[x0 + 18, 24], [x0 + 46, 18]], 0.6);
			// A thin moustache on everyone but the shocked one, who has dropped it and his toothpick.
			const eyeY = 39;
			if (mood === 'sly') {
				for (const x of [x0 + 24, x0 + 40]) {
					draw(s, [[x - 5, eyeY], [x + 5, eyeY]], 1.4);
					dot(s, x + 1, eyeY + 1.6, 1.4);
				}
				draw(s, [[x0 + 24, 55], [x0 + 32, 56], [x0 + 41, 52]], 1.3);
				draw(s, [[x0 + 38, 54], [x0 + 52, 50]], 1.1);
			} else if (mood === 'smug') {
				draw(s, arc(x0 + 24, eyeY + 2, 4.5, 3.5, 200, 340, 6), 1.4);
				draw(s, [[x0 + 36, eyeY + 1], [x0 + 45, eyeY + 1]], 1.4);
				const grin: P[] = [...arc(x0 + 32, 52, 10, 7, 0, 180, 10), [x0 + 22, 52]];
				dab(s, grin, SHIRT);
				loop(s, grin, 1.3);
				draw(s, [[x0 + 23, 53.5], [x0 + 41, 53.5]], 0.6);
			} else if (mood === 'shocked') {
				for (const x of [x0 + 24, x0 + 40]) {
					loop(s, ellipse(x, eyeY, 5, 6, 12), 1.2);
					dot(s, x, eyeY + 1, 1.6);
					draw(s, [[x - 5, eyeY - 10], [x + 4, eyeY - 12]], 1.2);
				}
				const mouth = ellipse(x0 + 32, 56, 5, 7, 12);
				dab(s, mouth, '#6b3b3b');
				loop(s, mouth, 1.2);
			} else {
				for (const x of [x0 + 24, x0 + 40]) {
					loop(s, ellipse(x, eyeY, 4.5, 5, 12), 1.1);
					dot(s, x, eyeY + 1, 1.5);
				}
				draw(s, [[x0 + 18, eyeY - 8], [x0 + 28, eyeY - 6]], 1.2);
				draw(s, [[x0 + 36, eyeY - 6], [x0 + 46, eyeY - 8]], 1.2);
				draw(s, [[x0 + 22, 56], [x0 + 26, 53], [x0 + 30, 56], [x0 + 34, 53], [x0 + 38, 56], [x0 + 42, 53]], 1.2);
				for (const [x, y] of [[x0 + 12, 36], [x0 + 52, 34], [x0 + 50, 48]] as P[]) {
					const drop: P[] = [[x, y - 5], [x + 3, y + 1], [x, y + 4], [x - 3, y + 1]];
					dab(s, drop, BLUE);
					loop(s, drop, 0.9);
				}
			}
			if (mood !== 'shocked') draw(s, [[x0 + 23, 49], [x0 + 28, 47], [x0 + 32, 48.5], [x0 + 36, 47], [x0 + 41, 49]], 1.1);
			draw(s, [[x0 + 31, 42], [x0 + 29, 47], [x0 + 32, 47]], 0.8);
		}
	});
	return finish(s, '0 0 256 70', [], marks);
}

// A cup, 40 x 46, upside down on the box.
function cup(): string {
	const s = sheet(8401);
	const body: P[] = [[6, 44], [10, 6], [30, 6], [34, 44]];
	const marks = onAccent(s, () => {
		dab(s, body, RED);
		loop(s, body, 1.6);
		const base = ellipse(20, 6, 10, 2.6, 16);
		dab(s, base, '#c9564a');
		loop(s, base, 1.1);
		loop(s, ellipse(20, 44, 14, 2.4, 18), 1.3);
		draw(s, [[13, 12], [11, 38]], 1);
		draw(s, [[8, 20], [32, 20]], 0.6);
		draw(s, [[7.5, 30], [32.5, 30]], 0.6);
	});
	return finish(s, '0 0 40 46', [], marks);
}

// The ball, 14 x 14.
function ball(): string {
	const s = sheet(8501);
	const round = ellipse(7, 7, 6, 6, 16);
	const marks = onAccent(s, () => {
		dab(s, round, YELLOW);
		loop(s, round, 1.2);
		draw(s, arc(5, 5, 2.4, 2.4, 190, 280, 5), 0.8);
	});
	return finish(s, '0 0 14 14', [], marks);
}

// The dealer's speech bubble, 90 x 46, tail at the bottom left towards his face.
function bubble(): string {
	const s = sheet(8601);
	const shape: P[] = [[4, 14], [4, 28], [6, 34], [14, 36], [8, 45], [22, 36], [80, 36], [86, 30], [86, 9], [80, 3], [10, 3]];
	s.wash += `<path fill="${SHIRT}" d="${pathOf(shape, true)}"/>`;
	const marks = onAccent(s, () => loop(s, shape, 1.4));
	return finish(s, '0 0 90 46', [], marks);
}

write('payload-secret-street', street());
write('payload-secret-dealer', dealer());
write('payload-secret-faces', faces());
write('payload-secret-cup', cup());
write('payload-secret-ball', ball());
write('payload-secret-bubble', bubble());
