// The weapon shop for Type checking "a wrong type still builds": the shop wall and counter, three wares, the dwarf shopkeeper holding his slate in four moods, the purse full and empty, a coin, the satchel, and his speech bubble.
// Run from website/: node --experimental-strip-types scripts/example-art/types2-builds-shop.ts
// Every drawing is planned in scene units (the scene is 200 x 220), so the pen keeps one weight.
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { finish, onAccent } from './computed-name-kit.ts';
import { bubble } from './components-callback3-kit.ts';

const STEEL = '#dfe5ec';
const GOLD = '#ffd84d';
const GRIP = '#9a7b62';
const PINK = '#f7a8c4';
const WOOD = '#e2bf8f';
const RED = '#f2917f';
const GLASS = '#e4f1f4';
const CORK = '#d9b48c';
const LEATHER = '#c99b6d';
const SKIN = '#f3d2b5';
const BEARD = '#e39a5c';
const BANDANA = '#a9cdea';
const SHIRT = '#f6e7c4';
const APRON = '#b98d66';
const SLATE = '#3f4a45';
const SKY = '#dcecf6';
const PAPER = '#fbf6ea';

// A flat fill with no transparency, for things that must hide what is behind them.
const solid = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(poly, true)}"/>`);
const rect = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// The room, 200 x 220: a ceiling beam, a planked wall, the sword rack, the shield's nail, the potion shelf, a window onto the town, and the counter across the bottom.
function scene(): string {
	const s = sheet(8101);
	draw(s, [[0, 7], [200, 7.5]], 1.5);
	draw(s, [[0, 13], [200, 12.6]], 1.1);
	shade(s, rect(0, 7.6, 200, 12.4), -0.9, 3);
	// Plank seams, broken where the wares hang.
	const seam = (x: number, runs: [number, number][]) => {
		for (const [a, b] of runs) draw(s, [[x, a], [x + 0.6, (a + b) / 2], [x, b]], 0.6);
	};
	seam(30, [[14, 20], [50, 60], [108, 142]]);
	seam(58, [[14, 20], [50, 64], [108, 142]]);
	seam(102, [[14, 40], [50, 100]]);
	for (const [x, y] of [[44, 116], [16, 128], [86, 24]] as P[]) loop(s, ellipse(x, y, 1.6, 0.9, 8), 0.5);

	// The sword rack: a board with two pegs.
	const board = rect(4, 42, 98, 47);
	const marks = onAccent(s, () => {
		dab(s, board, WOOD);
		loop(s, board, 1.2);
		for (const x of [20, 80]) {
			dab(s, ellipse(x, 39.5, 2.4, 2.4, 12), WOOD);
			loop(s, ellipse(x, 39.5, 2.4, 2.4, 12), 1);
		}
		// The potion shelf on its bracket.
		const shelf = rect(72, 102, 104, 106);
		dab(s, shelf, WOOD);
		loop(s, shelf, 1.1);
		loop(s, [[76, 106], [76, 114], [84, 106]], 0.9);
		loop(s, [[100, 106], [100, 114], [92, 106]], 0.9);
		// The window: a pale sky, the town's roofs and the castle's tower with its pennant.
		const glass = roundRect(136, 18, 192, 54, 3);
		dab(s, glass, SKY);
		dab(s, [[162, 26], [162, 20], [171, 23]], PINK);
		draw(s, [[162, 36], [162, 20]], 0.9);
		loop(s, [[162, 26], [162, 20], [171, 23]], 0.8);
		loop(s, [[156, 54], [156, 36], [159, 36], [159, 33], [162, 33], [162, 36], [165, 36], [165, 33], [168, 33], [168, 36], [171, 36], [171, 54]], 0.9);
		dot(s, 163.5, 44, 1.2);
		draw(s, [[136, 46], [142, 40], [148, 46], [152, 42], [156, 45]], 0.9);
		draw(s, [[171, 47], [176, 41], [181, 47], [186, 43], [192, 48]], 0.9);
		draw(s, [[176, 41], [176, 37], [178, 37], [178, 43]], 0.7);
		for (const [x, y] of [[141, 49], [181, 51]] as P[]) loop(s, rect(x, y, x + 3, y + 3), 0.6);
	});
	loop(s, roundRect(134, 16, 194, 56, 3.5), 1.6);
	draw(s, [[164, 16.5], [164, 55.5]], 1.3);
	draw(s, [[134.5, 36], [156, 36]], 1.1);
	draw(s, [[171, 36], [193.5, 36]], 1.1);
	draw(s, [[130, 58], [198, 58]], 1.6);
	shade(s, rect(131, 58.6, 197, 61), -0.9, 2.2);
	// The shield hangs from a nail by a strap.
	loop(s, [[24, 64], [27, 55], [35, 55], [38, 64]], 0.9);
	dot(s, 31, 55, 1.4);

	// The counter: a top seen from a little above, a lip, and a planked front.
	const top = rect(0, 142, 200, 150);
	const counter = onAccent(s, () => {
		dab(s, top, WOOD);
		draw(s, [[0, 142], [200, 141.6]], 1.4);
		draw(s, [[0, 150], [200, 150.4]], 1.8);
		for (const x of [36, 112, 170]) draw(s, [[x, 143], [x + 8, 149]], 0.5);
	});
	draw(s, [[0, 155], [200, 155.4]], 1.1);
	shade(s, rect(0, 151, 200, 154.6), -0.9, 2.2);
	for (const x of [20, 112, 182]) draw(s, [[x, 156], [x + 0.5, 186], [x, 215]], 0.8);
	for (const [x, y] of [[104, 204], [10, 206]] as P[]) loop(s, ellipse(x, y, 2.2, 1.1, 8), 0.6);
	draw(s, [[0, 216], [200, 215.6]], 1.5);
	shade(s, rect(0, 216.6, 200, 220), -0.9, 2.4);
	// A plank nailed to the counter's front; the page writes its words.
	const plaque: P[] = [[12, 166], [98, 164], [99, 192], [13, 194]];
	const sign = onAccent(s, () => {
		dab(s, plaque, WOOD);
		loop(s, plaque, 1.3);
		dot(s, 17, 170, 1.2);
		dot(s, 94, 168.6, 1.2);
		draw(s, [[30, 190], [44, 189.6]], 0.6);
	});
	return finish(s, '0 0 200 220', [], marks + counter + sign);
}

// The sword, 88 x 20, point to the right: pommel and gem, wrapped grip, crossguard, a blade with its fuller.
function sword(): string {
	const s = sheet(8201);
	const blade: P[] = [[24, 6.6], [80, 6.8], [87.4, 10], [80, 13.2], [24, 13.4]];
	const guard = roundRect(19.5, 1.5, 24.5, 18.5, 1.6);
	const grip = rect(9, 7.6, 19.5, 12.4);
	const pommel = ellipse(6, 10, 4, 4, 18);
	const marks = onAccent(s, () => {
		dab(s, blade, STEEL);
		dab(s, guard, GOLD);
		dab(s, grip, GRIP);
		dab(s, pommel, GOLD);
		dab(s, ellipse(6, 10, 1.6, 1.6, 10), PINK);
		loop(s, blade, 1.3);
		draw(s, [[27, 10], [72, 10.1]], 0.7);
		shade(s, [[25, 10.6], [80, 10.6], [86, 10.2], [80, 13], [25, 13.2]], -0.9, 2);
		loop(s, guard, 1.2);
		loop(s, grip, 1.1);
		for (const x of [11.5, 14.5, 17.5]) draw(s, [[x, 7.8], [x + 1.6, 12.2]], 0.7);
		loop(s, pommel, 1.2);
		loop(s, ellipse(6, 10, 1.6, 1.6, 10), 0.6);
	});
	return finish(s, '0 0 88 20', [], marks);
}

// The shield, 42 x 42: a round wooden shield with a steel rim and boss, quartered in red.
function shield(): string {
	const s = sheet(8301);
	const [cx, cy] = [21, 21];
	const rim = ellipse(cx, cy, 19.6, 19.6, 40);
	const face = ellipse(cx, cy, 16.4, 16.4, 36);
	const boss = ellipse(cx, cy, 4.6, 4.6, 16);
	const quarter = (from: number, to: number): P[] => [[cx, cy], ...arc(cx, cy, 16.4, 16.4, from, to, 10)];
	const marks = onAccent(s, () => {
		dab(s, rim, STEEL);
		dab(s, face, WOOD);
		dab(s, quarter(180, 270), RED);
		dab(s, quarter(0, 90), RED);
		dab(s, boss, STEEL);
		loop(s, rim, 1.4);
		loop(s, face, 1.1);
		for (const x of [12, 30]) draw(s, [[x, cy - Math.sqrt(16.2 ** 2 - (x - cx) ** 2)], [x, cy + Math.sqrt(16.2 ** 2 - (x - cx) ** 2)]], 0.5);
		draw(s, [[cx - 16.2, cy], [cx + 16.2, cy]], 0.6);
		draw(s, [[cx, cy - 16.2], [cx, cy + 16.2]], 0.6);
		loop(s, boss, 1.1);
		draw(s, arc(cx - 1.2, cy - 1.2, 2.2, 2.2, 200, 260, 4), 0.6);
		for (let a = 20; a < 360; a += 45) {
			const t = (a * Math.PI) / 180;
			dot(s, cx + Math.cos(t) * 18, cy + Math.sin(t) * 18, 0.8);
		}
		shade(s, [...arc(cx, cy, 16, 16, 20, 160, 10)], -0.9, 2.4);
	});
	return finish(s, '0 0 42 42', [], marks);
}

// The potion, 20 x 28: a round flask of red potion with a cork.
function potion(): string {
	const s = sheet(8401);
	const flask: P[] = [[7.4, 6], [12.6, 6], [12.6, 11], ...arc(10, 19, 8.6, 8.4, -62, 242, 26), [7.4, 11]];
	const liquid: P[] = [...arc(10, 19, 7.4, 7.2, -14, 194, 20)];
	const cork = roundRect(6.6, 1.2, 13.4, 6.4, 1);
	const marks = onAccent(s, () => {
		dab(s, flask, GLASS);
		dab(s, liquid, RED);
		dab(s, cork, CORK);
		loop(s, flask, 1.2);
		draw(s, [[3, 17.5], [6, 16.8], [10, 17.4], [14, 16.6], [17, 17.4]], 0.7);
		draw(s, arc(10, 19, 5.6, 5.6, 200, 240, 4), 0.8);
		loop(s, cork, 1);
		draw(s, [[7, 6.4], [13, 6.4]], 0.9);
		for (const [x, y] of [[12, 22], [8, 24], [13, 25.4]] as P[]) loop(s, ellipse(x, y, 0.8, 0.8, 8), 0.5);
	});
	return finish(s, '0 0 20 28', [], marks);
}

// The shopkeeper, 96 x 92 a frame: a dwarf in a bandana, his big ginger beard spilling over the chalk slate he holds in both hands. His body ends at the back edge of the counter.
type Mood = 'idle' | 'rich' | 'thanks' | 'short';
const MOODS: Mood[] = ['idle', 'rich', 'thanks', 'short'];

function keeper(mood: Mood): string {
	const s = sheet(8501 + MOODS.indexOf(mood) * 17);
	const cx = 48;
	const head = ellipse(cx, 26, 15, 16, 30);
	const bandana: P[] = [...arc(cx, 26, 15.2, 16.2, 184, 356, 16), [cx + 12, 18], [cx - 12, 18]];
	const beard: P[] = [
		[33, 27], [35.5, 34], [40, 38.6], [cx, 40], [56, 38.6], [60.5, 34], [63, 27],
		[66, 36], [66.5, 47], [63, 56], [57, 60.5], [52.5, 58.4], [48, 62], [43.5, 58.4], [39, 60.5], [33, 56], [29.5, 47], [30, 36],
	];
	const body: P[] = [[24, 44], [72, 44], [80, 56], [84, 92], [12, 92], [16, 56]];
	const slate = rect(8, 52, 88, 84);
	const board = rect(12.5, 56, 83.5, 80);
	const marks = onAccent(s, () => {
		dab(s, body, SHIRT);
		// The slate: a wooden frame round a slate that hides what is behind it.
		dab(s, slate, CORK);
		solid(s, board, SLATE);
		draw(s, [[16, 56], [24, 44], [33, 43.4]], 1.3);
		draw(s, [[63, 43.4], [72, 44], [80, 56]], 1.3);
		// The frame's top edges stop where the beard hangs over them.
		draw(s, [[8, 52], [31, 52]], 1.4);
		draw(s, [[65, 52], [88, 52]], 1.4);
		draw(s, [[88, 52], [88.4, 84], [8, 84.4], [8, 52]], 1.4);
		draw(s, [[12.5, 56], [30.6, 56]], 0.9);
		draw(s, [[65.4, 56], [83.5, 56], [83.5, 80], [12.5, 80], [12.5, 56]], 0.9);
		// Arms down the sides, a hand gripping each edge of the frame.
		for (const side of [-1, 1]) {
			const arm: P[] = side < 0 ? [[16, 56], [10, 60], [6, 70], [10, 72], [12, 64], [16, 60]] : [[80, 56], [86, 60], [90, 70], [86, 72], [84, 64], [80, 60]];
			dab(s, arm, SHIRT);
			loop(s, arm, 1);
			const hand = ellipse(side < 0 ? 9.6 : 86.4, 72, 3.8, 4.4, 14);
			dab(s, hand, SKIN);
			loop(s, hand, 1.1);
			const x = side < 0 ? 11 : 85;
			draw(s, [[x, 70], [x + side * -2.6, 70.4]], 0.7);
			draw(s, [[x, 73], [x + side * -2.6, 73.4]], 0.7);
		}
		// The apron below the slate, down to the counter.
		dab(s, rect(30, 84, 66, 92), APRON);
		draw(s, [[14, 84], [13, 92]], 1.2);
		draw(s, [[82, 84], [83, 92]], 1.2);
		draw(s, [[30, 84], [30, 92]], 0.9);
		draw(s, [[66, 84], [66, 92]], 0.9);

		// The head, then the beard over the slate's top.
		dab(s, head, SKIN);
		dab(s, bandana, BANDANA);
		solid(s, beard, BEARD);
		draw(s, arc(cx, 26, 15, 16, 166, 374, 22), 1.3);
		loop(s, bandana, 1.1);
		draw(s, [[cx + 12, 18], [cx + 19, 15], [cx + 21, 20]], 0.9);
		draw(s, [[cx + 13, 19.5], [cx + 20, 24], [cx + 17, 26]], 0.9);
		loop(s, ellipse(32.6, 27, 2.6, 4, 12), 1);
		loop(s, ellipse(63.4, 27, 2.6, 4, 12), 1);
		loop(s, beard, 1.2);
		for (const [x0, y0, x1, y1] of [[36, 44, 38, 54], [44, 46, 45, 56], [52, 46, 51, 56], [60, 44, 58, 54]]) draw(s, [[x0, y0], [(x0 + x1) / 2 + 0.6, (y0 + y1) / 2], [x1, y1]], 0.6);
		shade(s, [[33, 48], [63, 48], [60, 56], [36, 56]], -0.9, 2.6);
		// The nose and the moustache.
		dab(s, ellipse(cx, 31, 3.8, 3.4, 14), '#eebfa0');
		loop(s, ellipse(cx, 31, 3.8, 3.4, 14), 1.1);
		draw(s, [[cx - 1, 35], [cx - 6, 34.4], [cx - 10, 37]], 1);
		draw(s, [[cx + 1, 35], [cx + 6, 34.4], [cx + 10, 37]], 1);
		for (const x of [38.5, 57.5]) dab(s, ellipse(x, 31.5, 2.2, 1.4, 10), PINK);
		face(s, mood);
	});
	return finish(s, '0 0 96 92', [], marks);
}

function face(s: Sheet, mood: Mood) {
	const [l, r, y] = [42, 54, 24.5];
	if (mood === 'idle') {
		dot(s, l, y, 1.3);
		dot(s, r, y, 1.3);
		draw(s, [[l - 3.4, y - 4.2], [l + 2.6, y - 4.6]], 1);
		draw(s, [[r - 2.6, y - 4.6], [r + 3.4, y - 4.2]], 1);
		draw(s, arc(48, 37.4, 3.6, 2.2, 20, 160, 8), 1);
	}
	if (mood === 'rich') {
		// Gold coins for eyes and a wide open grin.
		for (const x of [l, r]) {
			dab(s, ellipse(x, y, 3.4, 3.4, 14), GOLD);
			loop(s, ellipse(x, y, 3.4, 3.4, 14), 1);
			loop(s, ellipse(x, y, 1.8, 1.8, 10), 0.6);
		}
		draw(s, [[l - 3.6, y - 6], [l + 2.4, y - 7.2]], 1);
		draw(s, [[r - 2.4, y - 7.2], [r + 3.6, y - 6]], 1);
		const grin: P[] = [[42, 36.6], [54, 36.6], ...arc(48, 36.6, 6, 4.4, 10, 170, 10)];
		solid(s, grin, '#6b3f2e');
		loop(s, grin, 1);
		for (const [x, y2] of [[28, 10], [68, 10], [24, 20]] as P[]) {
			draw(s, [[x - 2.4, y2], [x + 2.4, y2]], 0.8);
			draw(s, [[x, y2 - 2.4], [x, y2 + 2.4]], 0.8);
		}
	}
	if (mood === 'thanks') {
		draw(s, arc(l, y + 0.6, 2.4, 1.8, 200, 340, 6), 1);
		draw(s, arc(r, y + 0.6, 2.4, 1.8, 200, 340, 6), 1);
		draw(s, [[l - 3.4, y - 5], [l + 2.6, y - 5.6]], 1);
		draw(s, [[r - 2.6, y - 5.6], [r + 3.4, y - 5]], 1);
		draw(s, arc(48, 37, 4.4, 3, 15, 165, 10), 1.1);
	}
	if (mood === 'short') {
		// Brows down, a flat mouth and a puff of steam.
		dot(s, l, y + 0.6, 1.3);
		dot(s, r, y + 0.6, 1.3);
		draw(s, [[l - 3.6, y - 4.8], [l + 2.8, y - 2.6]], 1.2);
		draw(s, [[r - 2.8, y - 2.6], [r + 3.6, y - 4.8]], 1.2);
		draw(s, [[44, 38.6], [48, 37.8], [52, 38.6]], 1.1);
		loop(s, ellipse(70, 12, 3.4, 2.6, 12), 0.8);
		loop(s, ellipse(75, 8, 2.4, 2, 10), 0.7);
	}
}

// The purse, 44 x 38 a frame: full and tied, then empty and limp. A pale patch on its front, a coin drawn on it, carries the gold count.
function purse(full: boolean): string {
	const s = sheet(full ? 8601 : 8611);
	const body: P[] = full
		? [[15, 12], [29, 12], [36, 18], [40, 27], [38, 34], [30, 37], [14, 37], [6, 34], [4, 27], [8, 18]]
		: [[14, 22], [30, 21], [38, 27], [42, 33], [38, 37], [22, 37.4], [6, 37], [2, 33], [6, 27]];
	const ruffle: P[] = full
		? [[15, 12], [12, 6], [16, 3], [20, 6], [22, 2.6], [25, 6], [29, 3], [33, 6.4], [29, 12]]
		: [[14, 22], [8, 19], [12, 17], [18, 19.4], [24, 17], [30, 19], [36, 17.4], [34, 22], [30, 21]];
	const patch = full ? roundRect(9, 22, 35, 33, 2) : roundRect(9, 27, 35, 36, 2);
	const marks = onAccent(s, () => {
		dab(s, body, LEATHER);
		dab(s, ruffle, LEATHER);
		if (full) {
			for (const [x, y] of [[19, 5.4], [25, 4.4]] as P[]) dab(s, ellipse(x, y, 3, 2, 12), GOLD);
		}
		solid(s, patch, PAPER);
		loop(s, body, 1.3);
		loop(s, ruffle, 1.1);
		if (full) {
			for (const [x, y] of [[19, 5.4], [25, 4.4]] as P[]) loop(s, ellipse(x, y, 3, 2, 12), 0.8);
			draw(s, [[14, 12.4], [22, 13.4], [30, 12.4]], 1.2);
			draw(s, [[22, 13.4], [19, 18], [17, 17]], 0.9);
			draw(s, [[22, 13.4], [25, 18.4], [27.6, 17.4]], 0.9);
		} else {
			draw(s, [[12, 22.4], [22, 23.4], [32, 22]], 1.1);
			draw(s, [[22, 23.4], [26, 25], [29, 24]], 0.8);
			draw(s, [[10, 26], [16, 29]], 0.6);
			draw(s, [[34, 26], [30, 29]], 0.6);
		}
		loop(s, patch, 0.8);
		const mark = ellipse(13.8, full ? 27.5 : 31.5, 2.8, 2, 12);
		dab(s, mark, GOLD);
		loop(s, mark, 0.7);
		shade(s, full ? [[6, 33], [38, 33], [30, 36.6], [14, 36.6]] : [[4, 35], [40, 35], [30, 37], [10, 37]], -0.9, 2);
	});
	return finish(s, '0 0 44 38', [], marks);
}

// One gold coin seen at a slant, 7 x 5.
function coin(): string {
	const s = sheet(8701);
	const face = ellipse(3.5, 2.5, 3.1, 2, 14);
	const marks = onAccent(s, () => {
		dab(s, face, GOLD);
		loop(s, face, 0.8);
		draw(s, arc(3.5, 2.5, 1.6, 0.9, 200, 330, 5), 0.5);
	});
	return finish(s, '0 0 7 5', [], marks);
}

// The customer's satchel, 68 x 64, standing on the floor against the counter. Its back and its front are two drawings, so what you buy sits between them.
function satchel(part: 'back' | 'front'): string {
	const s = sheet(part === 'back' ? 8801 : 8811);
	const back: P[] = [[6, 9], [62, 9], [63, 22], [5, 22]];
	const mouth: P[] = [[8, 15], [60, 15], [58, 21], [10, 21]];
	const front: P[] = [[4, 19], [64, 19], [66, 56], [60, 63], [8, 63], [2, 56]];
	const flap: P[] = [[4, 19], [64, 19], [60, 38], [8, 38]];
	const marks = onAccent(s, () => {
		if (part === 'back') {
			const handle: P[] = [[24, 9.4], ...arc(34, 9.4, 10, 7.6, 180, 360, 12), [44, 9.4], ...arc(34, 9.4, 7.4, 5.2, 360, 180, 12)];
			dab(s, handle, APRON);
			loop(s, handle, 1);
			dab(s, back, APRON);
			loop(s, back, 1.2);
			solid(s, mouth, '#7d5d43');
			loop(s, mouth, 0.9);
		} else {
			dab(s, front, LEATHER);
			dab(s, flap, APRON);
			loop(s, front, 1.4);
			loop(s, flap, 1.2);
			const buckle = roundRect(29, 34, 39, 42, 1.4);
			dab(s, buckle, GOLD);
			loop(s, buckle, 1);
			draw(s, [[34, 38], [34, 42]], 0.8);
			for (const x of [10, 58]) draw(s, [[x, 42], [x, 58]], 0.6);
			shade(s, [[6, 50], [62, 50], [64, 56], [60, 62], [8, 62], [4, 56]], -0.9, 2.2);
		}
	});
	return finish(s, '0 0 68 64', [], marks);
}

const sprite = (frames: string[], w: number, h: number) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w * frames.length} ${h}">${frames
		.map((f, i) => f.replace(/^<svg[^>]*>/, `<svg x="${i * w}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`))
		.join('')}</svg>`;

write('types2-shop-scene', scene());
write('types2-shop-sword', sword());
write('types2-shop-shield', shield());
write('types2-shop-potion', potion());
write('types2-shop-keeper', sprite(MOODS.map(keeper), 96, 92));
write('types2-shop-purse', sprite([purse(true), purse(false)], 44, 38));
write('types2-shop-coin', coin());
write('types2-shop-bag-back', satchel('back'));
write('types2-shop-bag-front', satchel('front'));
write('types2-shop-bubble', bubble(8951, 0.84));
