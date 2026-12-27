// Red light, green light, for the Shared "reach a value from anywhere" take: a dusty field under a painted sky wall, a bare tree, three masked guards, the giant doll from the front and the back, and five players in green tracksuits.
import { PINK, YELLOW, arc, dab, dot, draw, loop, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, DARK, box, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const ORANGE = '#f4a259';
const HAIR = '#3a322b';
const SUIT = '#7cc0a4';
const GUARD = '#f08bb0';
const DOLL_SKIN = '#f6dcc4';

// The field is 300 x 440: the wall's foot at y 100, five lanes of 66 below it from y 104, the start line at x 40, the finish line at x 150.
const WALL = 100;
const LANE = 66;

// A guard in a pink suit and hood, standing at the wall, its black mask cut with one shape. Drawn at 22 x 60 around cx.
function guard(s: Sheet, cx: number, mask: 'circle' | 'triangle' | 'square'): string {
	const foot = WALL + 2;
	const k = 1.3;
	const at = (x: number, y: number): P => [cx + x * k, foot - y * k];
	const suit: P[] = [at(-7, 30), at(7, 30), at(8, 2), at(-8, 2)];
	const hood = ellipse(cx, foot - 37 * k, 7 * k, 8 * k, 18);
	const face = ellipse(cx, foot - 37 * k, 5 * k, 6 * k, 14);
	dab(s, suit, GUARD);
	dab(s, hood, GUARD);
	const [mx, my] = [cx, foot - 37 * k];
	const shape: P[] =
		mask === 'circle'
			? ellipse(mx, my, 2.6, 2.6, 12)
			: mask === 'triangle'
				? [[mx, my - 3.6], [mx + 3.4, my + 2.4], [mx - 3.4, my + 2.4]]
				: box(mx - 2.6, my - 2.6, mx + 2.6, my + 2.6);
	const cut = `<path fill="none" stroke="${CREAM}" stroke-width="1.1" stroke-linejoin="round" d="M${shape.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z"/>`;
	return (
		onAccent(s, () => {
			loop(s, suit, 1.2);
			draw(s, [at(0, 14), at(0, 2)], 0.8);
			draw(s, [at(-7, 27), at(-10, 14)], 1);
			draw(s, [at(7, 27), at(10, 14)], 1);
			loop(s, hood, 1.2);
			draw(s, [at(-4, 15), at(4, 15)], 1.6);
			dab(s, face, HAIR);
		}) + cut
	);
}

function field(): string {
	const s = sheet(8101);
	const marks: string[] = [];
	// The wall painted as a sky, with its clouds.
	draw(s, [[0, WALL], [300, WALL + 0.5]], 1.7);
	draw(s, [[0, 4], [300, 3.5]], 1.2);
	for (const [x, y, w] of [[60, 30, 30], [140, 22, 36], [118, 70, 22]] as const) {
		const cloud: P[] = [...arc(x, y, w * 0.5, 7, 180, 360, 10), ...arc(x + w * 0.45, y + 1, w * 0.3, 6, 270, 450, 8), [x - w * 0.5, y + 7]];
		dab(s, cloud, CREAM);
		marks.push(onAccent(s, () => loop(s, cloud, 1)));
	}
	dab(s, box(0, 4, 300, 10), BLUE);
	// The bare tree behind the doll.
	draw(s, [[282, WALL], [281, 60], [285, 30], [281, 8]], 2.4);
	draw(s, [[288, WALL], [289, 64], [287, 36]], 1.6);
	for (const twig of [[[282, 54], [268, 38], [258, 36]], [[284, 36], [296, 20]], [[282, 22], [272, 10]], [[284, 28], [294, 12]], [[283, 68], [299, 54]]] as P[][]) draw(s, twig, 1.1);
	// The sand: a few ridges and pebbles.
	for (const [x, y] of [[110, 150], [160, 210], [70, 280], [130, 350], [250, 300], [90, 420], [240, 410]] as P[]) draw(s, arc(x, y, 9, 2, 200, 340, 6), 0.6);
	for (const [x, y] of [[96, 196], [150, 128], [204, 380], [120, 260], [60, 340]] as P[]) loop(s, ellipse(x, y, 1.6, 1, 8), 0.6);
	// The chalk between the lanes, then start and finish.
	for (let lane = 1; lane < 5; lane++) {
		const y = WALL + 4 + lane * LANE;
		for (let x = 4; x < 296; x += 14) draw(s, [[x, y], [x + 7, y]], 0.5);
	}
	const bottom = WALL + 4 + 5 * LANE;
	for (let y = WALL + 4; y < bottom; y += 8) draw(s, [[40, y], [40, y + 4.5]], 1);
	draw(s, [[150, WALL + 4], [150, bottom]], 1.6);
	draw(s, [[154, WALL + 4], [154, bottom]], 1);
	marks.push(guard(s, 18, 'circle'), guard(s, 42, 'triangle'), guard(s, 66, 'square'));
	return finish(s, '0 0 300 440', [], marks.join(''));
}

// The doll, 80 x 140, feet on y 136: from the front, eyes on the field, or from the back, turned to the wall.
function doll(front: boolean): string {
	const s = sheet(front ? 8201 : 8231);
	const head = ellipse(40, 34, 18, 18, 30);
	const dress: P[] = [[26, 60], [54, 60], [62, 112], [18, 112]];
	const shirt: P[] = [[24, 54], [56, 54], [60, 68], [54, 70], [26, 70], [20, 68]];
	const arms = [[[21, 64], [16, 90], [20, 98], [25, 72]], [[59, 64], [64, 90], [60, 98], [55, 72]]] as P[][];
	const socks = [box(28, 112, 36, 128), box(44, 112, 52, 128)];
	const shoes = [roundRect(25, 127, 37, 135, 3), roundRect(43, 127, 55, 135, 3)];
	const bob: P[] = front
		? [[21, 46], [20, 26], [28, 14], [40, 10], [52, 14], [60, 26], [59, 46], [55, 46], [55, 28], [25, 28], [25, 46]]
		: [[21, 48], [20, 26], [28, 14], [40, 10], [52, 14], [60, 26], [59, 48], [40, 50]];
	const tails = [ellipse(17, 38, 5, 4, 12), ellipse(63, 38, 5, 4, 12)];
	dab(s, shirt, YELLOW);
	for (const arm of arms) dab(s, arm, DOLL_SKIN);
	dab(s, dress, ORANGE);
	for (const sock of socks) dab(s, sock, CREAM);
	for (const shoe of shoes) dab(s, shoe, HAIR);
	dab(s, head, DOLL_SKIN);
	dab(s, bob, HAIR);
	for (const tail of tails) dab(s, tail, HAIR);
	const marks = onAccent(s, () => {
		loop(s, shirt, 1.3);
		for (const arm of arms) loop(s, arm, 1.2);
		loop(s, dress, 1.5);
		if (front) {
			draw(s, [[30, 60], [30, 54]], 1.1);
			draw(s, [[50, 60], [50, 54]], 1.1);
			draw(s, arc(40, 54, 7, 4, 0, 180, 8), 1);
			loop(s, box(33, 76, 47, 84), 0.9);
		} else {
			draw(s, [[29, 60], [51, 54]], 1.1);
			draw(s, [[51, 60], [29, 54]], 1.1);
		}
		for (const x of [26, 40, 54]) draw(s, [[x, 92], [x + (x - 40) * 0.2, 112]], 0.6);
		for (const sock of socks) loop(s, sock, 1);
		loop(s, head, 1.4);
		if (front) {
			for (const x of [33, 47]) {
				loop(s, ellipse(x, 37, 4, 4.6, 14), 1);
				dot(s, x, 37.5, 2.3);
			}
			dab(s, ellipse(29, 44, 3.2, 2, 10), PINK);
			dab(s, ellipse(51, 44, 3.2, 2, 10), PINK);
			draw(s, arc(40, 45, 3, 2, 20, 160, 6), 1);
		}
	});
	// Her outline in the page's ink too, so the black hair and shoes keep their edge on a dark page.
	loop(s, bob, 1);
	for (const tail of tails) loop(s, tail, 0.8);
	for (const shoe of shoes) loop(s, shoe, 0.9);
	loop(s, dress, 0.8);
	// The hair and shoes are drawn over in pale ink, since they are black.
	const pale = sheet(front ? 8261 : 8291);
	draw(pale, front ? [[26, 27], [54, 27]] : [[40, 14], [40, 46]], 0.6);
	for (const tail of tails) draw(pale, [[tail[0]![0] - 2, tail[0]![1] - 2], [tail[0]![0] - 2, tail[0]![1] + 2]], 1.6);
	if (front) {
		for (const x of [33, 47]) draw(pale, [[x - 1.4, 35.6], [x - 0.6, 35.6]], 0.9);
	}
	const shine = `<path fill="#fbf6ea" d="${pale.ink}"/>`;
	const tailBands = tails.map((tail) => `<path fill="${YELLOW}" d="M${tail[0]![0] - 3.2},${tail[0]![1] - 2.6}h2.4v5.2h-2.4z"/>`).join('');
	return finish(s, '0 0 80 140', [], marks + shine + tailBands);
}

interface Player {
	skin: string;
	/** Height from the feet to the top of the head. */
	tall: number;
	look: 'beard' | 'hijab' | 'braids' | 'shaved' | 'curls';
}

// Oldest first: a man with a white beard, a young woman in a hijab, a tall woman with box braids, a short man with a shaved head, a teenager with curls.
const PLAYERS: Player[] = [
	{ skin: '#ecc7a4', tall: 46, look: 'beard' },
	{ skin: '#c98d62', tall: 44, look: 'hijab' },
	{ skin: '#8d5a3b', tall: 50, look: 'braids' },
	{ skin: '#d9a679', tall: 40, look: 'shaved' },
	{ skin: '#e6b994', tall: 43, look: 'curls' },
];

// One player in a 44 x 54 cell at (ox, oy), running right; feet on y 51. Frame 0 and 1 are the two strides, 2 is safe, arms up.
function player(s: Sheet, ox: number, oy: number, who: Player, frame: number): string {
	const at = (x: number, y: number): P => [ox + x, oy + y];
	const foot = 51;
	const k = who.tall / 46;
	const hip = foot - 19 * k;
	const neck = foot - 37 * k;
	const lean = frame === 2 ? 0 : 3;
	const hx = 22 + lean + 2;
	const hy = foot - who.tall + 6;
	const torso: P[] = [at(18 + lean, neck), at(26 + lean, neck), at(25, hip), at(17, hip)];
	const legs: P[][] =
		frame === 2
			? [[at(19, hip), at(17, foot)], [at(23, hip), at(25, foot)]]
			: frame === 0
				? [[at(20, hip), at(29, hip + 8 * k), at(32, foot - 3)], [at(21, hip), at(16, hip + 9 * k), at(8, foot - 5)]]
				: [[at(21, hip), at(24, hip + 9 * k), at(22, foot)], [at(20, hip), at(18, hip + 8 * k), at(13, foot)]];
	const arms: P[][] =
		frame === 2
			? [[at(19, neck + 3), at(13, neck - 6), at(12, neck - 14)], [at(25, neck + 3), at(31, neck - 6), at(32, neck - 14)]]
			: frame === 0
				? [[at(20 + lean, neck + 3), at(14 + lean, neck + 9), at(10 + lean, neck + 5)], [at(24 + lean, neck + 3), at(30 + lean, neck + 9), at(34 + lean, neck + 4)]]
				: [[at(20 + lean, neck + 3), at(26 + lean, neck + 10), at(31 + lean, neck + 8)], [at(24 + lean, neck + 3), at(18 + lean, neck + 10), at(13 + lean, neck + 9)]];
	const head = ellipse(ox + hx, oy + hy, 5.4, 6, 18);
	dab(s, torso, SUIT);
	dab(s, head, who.skin);
	const scarf: P[] = [...arc(ox + hx, oy + hy, 7, 7.8, 70, 300, 14), at(hx + 3, hy - 4), at(hx + 4, hy + 5)];
	if (who.look === 'hijab') {
		dab(s, scarf, '#b9a7d9');
		dab(s, ellipse(ox + hx + 1.6, oy + hy + 0.4, 3.8, 4.6, 14), who.skin);
	}
	if (who.look === 'braids') dab(s, arc(ox + hx, oy + hy - 1, 6.4, 6.2, 150, 380, 12), HAIR);
	if (who.look === 'curls') dab(s, arc(ox + hx, oy + hy - 1, 6.6, 6.4, 150, 390, 12), '#6b4a32');
	// Limbs: a dark band with the suit's green inside it.
	const band = (limb: P[], w: number, colour: string) =>
		`<path fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="M${limb.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}"/>`;
	const limbs = [...legs, ...arms].map((limb, i) => band(limb, i < 2 ? 5 : 4.2, DARK) + band(limb, i < 2 ? 3 : 2.3, SUIT)).join('');
	return limbs + onAccent(s, () => {
		loop(s, torso, 1.1);
		// The white number patch and the trim down the side.
		loop(s, [at(20 + lean, neck + 4), at(24 + lean, neck + 4), at(24 + lean * 0.8, neck + 8), at(20 + lean * 0.8, neck + 8)], 0.6);
		for (const leg of legs) {
			const end = leg.at(-1);
			if (end) dot(s, end[0] + 1.5, end[1] + 0.5, 1.6);
		}
		loop(s, head, 1);
		const eye = frame === 2 ? 0 : 2.6;
		dot(s, ox + hx + eye, oy + hy - 0.4, 0.7);
		draw(s, [[ox + hx + eye - 1.6, oy + hy + 3], [ox + hx + eye + 0.6, oy + hy + 3]], 0.6);
		if (who.look === 'beard') {
			draw(s, arc(ox + hx, oy + hy + 1, 6, 7.4, 20, 160, 8), 0.9);
			draw(s, arc(ox + hx, oy + hy - 1, 5.8, 5, 190, 260, 5), 0.8);
			draw(s, arc(ox + hx, oy + hy - 1, 5.8, 5, 280, 350, 5), 0.8);
		}
		if (who.look === 'hijab') loop(s, scarf, 0.9);
		if (who.look === 'braids') for (const dx of [-5, -3, -1]) draw(s, [[ox + hx + dx, oy + hy - 2], [ox + hx + dx - 3, oy + hy + 14]], 1.1);
		if (who.look === 'shaved') for (const [dx, dy] of [[-2, -4], [1, -5], [-4, -1], [3, -3]] as P[]) dot(s, ox + hx + dx, oy + hy + dy, 0.35);
		if (who.look === 'curls') for (const a of [170, 210, 250, 290, 330, 10]) loop(s, ellipse(ox + hx + Math.cos((a * Math.PI) / 180) * 6, oy + hy - 1 + Math.sin((a * Math.PI) / 180) * 6, 2.2, 2, 8), 0.6);
	});
}

function players(): string {
	const s = sheet(8401);
	const marks: string[] = [];
	PLAYERS.forEach((who, row) => {
		for (let frame = 0; frame < 3; frame++) {
			marks.push(player(s, frame * 44, row * 54, who, frame));
			const [x, y] = [frame * 44 + (frame === 2 ? 22 : 25) - 2, row * 54 + 51 - 37 * (who.tall / 46) + 4];
			s.wash += `<path fill="${CREAM}" d="M${x},${y}h4v4h-4z"/>`;
		}
	});
	return finish(s, '0 0 132 270', [], marks.join(''));
}

// The doll's words: 70 x 34, the tail pointing right to her.
function bubble(shout: boolean): string {
	const s = sheet(shout ? 8501 : 8531);
	const body = shout
		? Array.from({ length: 22 }, (_, i): P => {
				const a = (i / 22) * Math.PI * 2;
				const r = i % 2 ? 1 : 1.12;
				return [33 + Math.cos(a) * 30 * r, 16 + Math.sin(a) * 13 * r];
			})
		: roundRect(2, 3, 64, 29, 10);
	const tail: P[] = [[56, 22], [69, 28], [58, 15]];
	dab(s, [...body], CREAM);
	dab(s, tail, CREAM);
	const marks = onAccent(s, () => {
		loop(s, body, 1.2);
		draw(s, tail, 1.1);
	});
	return finish(s, '0 0 72 34', [], marks);
}

write('sh-light-field', field());
write('sh-light-doll', doll(true));
write('sh-light-doll-back', doll(false));
write('sh-light-players', players());
write('sh-light-sing', bubble(false));
write('sh-light-shout', bubble(true));
