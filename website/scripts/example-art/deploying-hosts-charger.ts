// The Deploying "same code, any host" figure: an airport charging counter with three sockets of different shapes, and a phone dock whose prongs fit whichever one it goes in.
// The scene is 720 x 360; the dock, its three sets of prongs and the lit screen share one 140 x 250 box. Run from website/: node --experimental-strip-types scripts/example-art/deploying-hosts-charger.ts
import { arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, RED, box, finish, part } from './shared-kit.ts';
import { GHOST, YELLOW, fill } from './shared-god-kit.ts';

const VIEW = '0 0 720 360';
const DOCK = '0 0 140 250';
const PINKISH = '#f4c9d6';
const PINK_TOP = '#f9dde6';
const HOLE = '#2d2a24';
const METAL = '#d6d2c8';
const WALL = '#9fc7b0';
const SKY = '#bfe1f5';
const STEEL = '#8a97a3';
const FLOOR = '#cfc2ab';
const COUNTER_TOP = '#f3b57f';
const COUNTER = '#e3935c';
export const SOCKETS = { node: 150, vercel: 360, cloudflare: 570 } as const;
const SOCKET_Y = 245;

const blob = (s: Sheet, poly: P[], colour: string, w = 1.1) => {
	fill(s, poly, colour);
	loop(s, poly, w);
};

// The scene, painted edge to edge inside a rounded frame in dark ink for both themes: a sage wall, the departures window with a plane going by, the wooden counter and its three sockets.
const FRAME = roundRect(2, 2, 718, 358, 12);
{
	const s = sheet(152001);
	let painted = '';
	painted += part(s, () => {
		fill(s, box(-4, -4, 724, 342), WALL);
		shade(s, box(0, 0, 720, 14), -0.3, 5);
		fill(s, box(-4, 340, 724, 364), FLOOR);
		for (const x of [60, 200, 340, 480, 620]) draw(s, [[x, 342], [x - 14, 360]], 0.7);
	});
	painted += part(s, () => {
		blob(s, box(70, 18, 650, 196), STEEL, 1.6);
		blob(s, box(78, 26, 642, 188), SKY, 0.9);
		for (const x of [263, 457]) blob(s, box(x - 4, 26, x + 4, 188), STEEL, 0.9);
		for (const [cx, cy, k] of [[200, 60, 0.9], [295, 150, 0.85], [410, 140, 0.8]] as [number, number, number][]) {
			blob(s, [...arc(cx, cy, 16 * k, 10 * k, 180, 360, 10), ...arc(cx + 18 * k, cy - 2, 12 * k, 12 * k, 200, 360, 10), [cx + 30 * k, cy + 2], [cx - 16 * k, cy + 2]], GHOST, 0.8);
		}
		// A plane climbing past the window, drawn small and level.
		blob(s, [[470, 92], [560, 84], [578, 86], [584, 91], [576, 96], [480, 100]], GHOST, 1.2);
		blob(s, [[548, 86], [566, 66], [574, 66], [566, 86]], GHOST, 1);
		blob(s, [[500, 94], [530, 112], [540, 112], [526, 95]], GHOST, 1);
		blob(s, [[476, 92], [466, 76], [474, 76], [490, 90]], RED, 0.9);
		for (let k = 0; k < 6; k++) dot(s, 500 + k * 11, 91, 1.2);
		shade(s, box(80, 180, 640, 186), -0.4, 3);
	});
	painted += part(s, () => {
		blob(s, [[20, 226], [700, 226], [712, 262], [8, 262]], COUNTER_TOP, 1.4);
		blob(s, box(8, 262, 712, 338), COUNTER, 1.4);
		shade(s, box(10, 264, 710, 274), -0.4, 2.6);
		for (const x of [255, 465]) draw(s, [[x, 278], [x, 334]], 0.7);
		for (const [host, cx] of Object.entries(SOCKETS)) {
			const plate = roundRect(cx - 62, SOCKET_Y - 13, cx + 62, SOCKET_Y + 13, 9, 4);
			blob(s, plate, GHOST, 1.2);
			shade(s, [[cx - 60, SOCKET_Y + 11], [cx + 60, SOCKET_Y + 11], [cx + 62, SOCKET_Y + 15], [cx - 62, SOCKET_Y + 15]], -0.3, 2.2);
			if (host === 'node') {
				blob(s, box(cx - 3, SOCKET_Y - 8, cx + 3, SOCKET_Y - 3), HOLE, 0.6);
				blob(s, box(cx - 22, SOCKET_Y + 2, cx - 10, SOCKET_Y + 5), HOLE, 0.6);
				blob(s, box(cx + 10, SOCKET_Y + 2, cx + 22, SOCKET_Y + 5), HOLE, 0.6);
				blob(s, roundRect(cx + 36, SOCKET_Y - 6, cx + 50, SOCKET_Y + 4, 2), RED, 0.8);
			}
			if (host === 'vercel') {
				blob(s, box(cx - 14, SOCKET_Y - 6, cx - 11, SOCKET_Y + 1), HOLE, 0.6);
				blob(s, box(cx + 11, SOCKET_Y - 6, cx + 14, SOCKET_Y + 1), HOLE, 0.6);
				blob(s, arc(cx, SOCKET_Y + 6, 3.4, 2.2, 180, 360, 8).concat([[cx + 3.4, SOCKET_Y + 8], [cx - 3.4, SOCKET_Y + 8]]), HOLE, 0.6);
			}
			if (host === 'cloudflare') {
				blob(s, ellipse(cx, SOCKET_Y, 26, 9, 28), '#c9c3b8', 1);
				blob(s, ellipse(cx - 10, SOCKET_Y, 3, 2, 10), HOLE, 0.5);
				blob(s, ellipse(cx + 10, SOCKET_Y, 3, 2, 10), HOLE, 0.5);
				for (const side of [-1, 1]) draw(s, [[cx + side * 4, SOCKET_Y - 8], [cx + side * 4, SOCKET_Y - 6]], 0.9);
			}
		}
	});
	const edge = part(s, () => loop(s, FRAME, 1.8));
	const marks = `<clipPath id="charger-frame"><path d="${pathOf(FRAME, true)}"/></clipPath><g clip-path="url(#charger-frame)">${painted}</g>${edge}`;
	write('deploying-hosts-charger-scene', finish(s, VIEW, [], marks));
}

// The dock with its phone, screen dark: the one thing to carry, pink.
{
	const s = sheet(152010);
	const marks = part(s, () => {
		const phone = roundRect(37, 14, 103, 150, 9);
		blob(s, phone, '#d9d4cc', 1.4);
		const screen = roundRect(43, 24, 97, 126, 4);
		blob(s, screen, '#4a4c56', 0.8);
		draw(s, [[62, 19], [78, 19]], 1.1);
		shade(s, [[78, 30], [94, 30], [94, 120], [86, 120]], -1.1, 3.4);
		blob(s, [[22, 136], [26, 128], [114, 128], [118, 136]], PINK_TOP, 1);
		const face = roundRect(22, 136, 118, 198, 5);
		blob(s, face, PINKISH, 1.5);
		blob(s, box(50, 131, 90, 135), HOLE, 0.5);
		fill(s, ellipse(104, 150, 3, 3, 10), '#8fc07a');
		loop(s, ellipse(104, 150, 3, 3, 10), 0.6);
		shade(s, [[24, 186], [116, 186], [116, 196], [24, 196]], -0.5, 2.4);
	});
	write('deploying-hosts-charger-dock', finish(s, DOCK, [], marks));
}

// The lit screen: the same small app on every host.
{
	const s = sheet(152020);
	const marks = part(s, () => {
		blob(s, roundRect(43, 24, 97, 126, 4), '#fff1b8', 0.8);
		blob(s, box(47, 30, 93, 40), BLUE, 0.6);
		blob(s, [[84, 31], [80, 36], [83, 36], [80, 40], [87, 34], [84, 34], [87, 31]], YELLOW, 0.4);
		const sail: P[] = [[70, 54], [70, 80], [86, 80]];
		blob(s, sail, GHOST, 0.9);
		blob(s, [[54, 84], [88, 84], [82, 94], [60, 94]], RED, 1);
		draw(s, [[70, 54], [70, 84]], 1);
		const sea: P[] = Array.from({ length: 23 }, (_, i) => [46 + i * 2, 98 + Math.sin(i / 1.6) * 2] as P);
		draw(s, sea, 1);
		draw(s, [[52, 108], [88, 108]], 1.2);
		draw(s, [[56, 116], [84, 116]], 0.8);
	});
	write('deploying-hosts-charger-screen', finish(s, DOCK, [], marks));
}

// Three sets of prongs under the dock, seen from the front.
const PRONGS: Record<keyof typeof SOCKETS, (s: Sheet) => void> = {
	node: (s) => {
		for (const x of [38, 94]) blob(s, box(x, 198, x + 9, 222), METAL, 1);
		blob(s, box(66, 198, 74, 226), METAL, 1);
		for (const x of [38, 94]) blob(s, box(x, 198, x + 9, 206), '#3b3a36', 0.6);
	},
	vercel: (s) => {
		for (const x of [46, 84]) blob(s, box(x, 198, x + 10, 220), METAL, 1);
		for (const x of [49, 87]) loop(s, ellipse(x + 2, 214, 1.6, 1.6, 8), 0.6);
		blob(s, [...arc(70, 198, 4, 1, 180, 360, 6), [74, 222], ...arc(70, 222, 4, 4, 0, 180, 8), [66, 198]], METAL, 1);
	},
	cloudflare: (s) => {
		for (const x of [50, 90]) blob(s, [[x - 4, 198], [x + 4, 198], [x + 4, 220], ...arc(x, 220, 4, 4, 0, 180, 8)], METAL, 1);
		blob(s, box(28, 198, 34, 206), METAL, 0.8);
		blob(s, box(106, 198, 112, 206), METAL, 0.8);
	},
};
for (const [host, prongs] of Object.entries(PRONGS)) {
	const s = sheet(152030 + host.length);
	const marks = part(s, () => {
		prongs(s);
		for (let k = 0; k < 3; k++) draw(s, [[30 + k * 30, 199], [40 + k * 30, 199]], 0.4);
	});
	write(`deploying-hosts-charger-prongs-${host}`, finish(s, DOCK, [], marks));
}
