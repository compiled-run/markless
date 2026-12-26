// Pasta for everyone, for the Shared "calculate it once" take: the front step with its doorbell, the dining table, the kitchen with the pot on the hob and the shopping list on the fridge, and six relatives who ring the bell one by one.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, DARK, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const ORANGE = '#f4a259';
const LILAC = '#b9a7d9';
const MINT = '#a8d8c8';
const WOOD = '#d9a86c';
const PASTA = '#f3d38f';
const HAIR = '#3a322b';
const WHITE_HAIR = '#ece6da';

const solid = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(poly, true)}"/>`);
// A stroke drawn as a coloured band with an ink edge, for strands and limbs.
const band = (points: P[], w: number, colour: string) =>
	`<path fill="none" stroke="${DARK}" stroke-width="${w + 1.1}" stroke-linecap="round" stroke-linejoin="round" d="${pathOf(points)}"/>` +
	`<path fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${pathOf(points)}"/>`;

type Look = 'braid' | 'glasses' | 'curls' | 'kufi' | 'bob' | 'cap' | 'hijab' | 'locs';
type Gift = 'bread' | 'sweets' | 'flowers' | 'oranges' | 'game' | 'bottle';

interface Person {
	skin: string;
	hair: string;
	top: string;
	look: Look;
	gift?: Gift;
	beard?: boolean;
	moustache?: boolean;
}

// In the order they ring: Dilnoza, Rahul, Lupe, Yusuf, Mei, Grandad Tomasz.
const FAMILY: Person[] = [
	{ skin: '#e2b48a', hair: HAIR, top: PINK, look: 'braid', gift: 'bread' },
	{ skin: '#b27548', hair: HAIR, top: BLUE, look: 'glasses', gift: 'sweets', beard: true },
	{ skin: '#c98d62', hair: '#5a3a26', top: ORANGE, look: 'curls', gift: 'flowers' },
	{ skin: '#6b4428', hair: HAIR, top: GREEN, look: 'kufi', gift: 'oranges', beard: true },
	{ skin: '#f1d2b0', hair: HAIR, top: YELLOW, look: 'bob', gift: 'game' },
	{ skin: '#f2c9a8', hair: WHITE_HAIR, top: LILAC, look: 'cap', gift: 'bottle', moustache: true },
];

// The two of you, already at the table.
const HOSTS: Person[] = [
	{ skin: '#a86f48', hair: HAIR, top: YELLOW, look: 'hijab' },
	{ skin: '#5c3b25', hair: HAIR, top: BLUE, look: 'locs' },
];

// A small person's fills are laid flat under the ink, a little off the line like the larger washes.
const tint = (s: Sheet, poly: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly.map(([x, y]): P => [x + 0.35, y - 0.25]), true)}"/>`);

// A head at (cx, cy), half-width r: hair behind, the face, then whatever sits on top. Fills go on the sheet; returns the dark marks.
function head(s: Sheet, cx: number, cy: number, r: number, who: Person, paper: P[][]): string {
	const ry = r * 1.15;
	const face = ellipse(cx, cy, r, ry, 22);
	// The hair on top of the head down to a fringe a third of the way down the face.
	const crown: P[] = [...arc(cx, cy - 0.3, r + 0.7, ry + 0.7, 192, 348, 12), [cx + r * 0.55, cy - ry * 0.42], [cx - r * 0.1, cy - ry * 0.5], [cx - r * 0.75, cy - ry * 0.36]];
	const scarf: P[] = [...arc(cx, cy + 0.4, r + 1.8, ry + 1.8, 150, 390, 16), [cx + r * 0.8, cy + ry + 3.4], [cx - r * 0.8, cy + ry + 3.4]];
	const cap: P[] = [[cx - r - 0.4, cy - ry * 0.3], ...arc(cx, cy - ry * 0.3, r + 0.4, ry * 0.78, 180, 360, 10), [cx + r + 2.8, cy - ry * 0.24]];
	const kufi: P[] = [[cx - r * 0.96, cy - ry * 0.42], ...arc(cx, cy - ry * 0.42, r * 0.96, ry * 0.62, 180, 360, 10)];
	const behind: P[][] = [];
	if (who.look === 'curls') behind.push([...arc(cx, cy - 1.4, r + 3.2, ry + 1.4, 140, 400, 22)]);
	if (who.look === 'bob') behind.push([[cx - r - 1.6, cy + ry * 0.62], ...arc(cx, cy - 0.5, r + 1.4, ry + 1, 180, 360, 12), [cx + r + 1.6, cy + ry * 0.62]]);
	if (who.look === 'braid') behind.push([[cx + r * 0.5, cy], [cx + r + 1.8, cy + ry + 1], [cx + r + 1.2, cy + ry + 9], [cx + r - 1.4, cy + ry + 9], [cx + r - 1, cy + ry]]);
	if (who.look === 'locs') for (const side of [-1, 1]) behind.push([[cx + side * (r - 1.5), cy - ry * 0.6], [cx + side * (r + 2.6), cy], [cx + side * (r + 2.4), cy + ry + 4], [cx + side * (r - 0.6), cy + ry + 4], [cx + side * (r - 0.4), cy]]);
	paper.push(face, ...behind);
	if (who.look === 'hijab') {
		paper.push(scarf);
		tint(s, scarf, ORANGE);
	}
	for (const part of behind) tint(s, part, who.hair);
	tint(s, face, who.skin);
	const covered = who.look === 'hijab' || who.look === 'cap' || who.look === 'kufi';
	if (!covered && who.look !== 'curls') tint(s, crown, who.hair);
	if (who.look === 'curls') tint(s, crown, who.hair);
	if (who.look === 'cap') tint(s, cap, '#9c8a76');
	if (who.look === 'kufi') tint(s, kufi, CREAM);
	if (who.look === 'cap') tint(s, arc(cx, cy, r + 0.3, ry + 0.3, 150, 210, 6).concat([[cx - r + 1, cy]]), who.hair);
	return onAccent(s, () => {
		// Only the outer edge of hair behind the face, so no line crosses it.
		for (const part of behind) draw(s, who.look === 'braid' ? part.slice(1) : who.look === 'locs' ? part.slice(1, 4) : part, 0.7);
		if (who.look === 'hijab') loop(s, scarf, 1);
		loop(s, face, 1.1);
		if (!covered) draw(s, crown.slice(12), 0.7);
		if (who.look === 'kufi') {
			loop(s, kufi, 0.9);
			for (let i = -2; i <= 2; i++) dot(s, cx + i * r * 0.36, cy - ry * 0.72, 0.4);
		}
		if (who.look === 'cap') {
			draw(s, cap, 1);
			draw(s, [[cx - r + 1, cy - ry * 0.36], [cx + r + 2.8, cy - ry * 0.26]], 0.8);
		}
		if (who.look === 'curls') for (const a of [200, 235, 270, 305, 340]) loop(s, ellipse(cx + Math.cos((a * Math.PI) / 180) * (r + 1.6), cy - 1.4 + Math.sin((a * Math.PI) / 180) * (ry + 0.4), 1.8, 1.6, 8), 0.5);
		if (who.look === 'braid') for (let i = 0; i < 3; i++) draw(s, [[cx + r - 1, cy + ry + 1.5 + i * 2.6], [cx + r + 1.4, cy + ry + 2.8 + i * 2.6]], 0.5);
		const eye = r * 0.38;
		for (const side of [-1, 1]) dot(s, cx + side * eye, cy + 0.2, 0.7);
		if (who.look === 'glasses') {
			for (const side of [-1, 1]) loop(s, ellipse(cx + side * eye, cy + 0.2, r * 0.27, r * 0.22, 10), 0.5);
			draw(s, [[cx - eye + r * 0.27, cy], [cx + eye - r * 0.27, cy]], 0.4);
		}
		if (who.moustache) s.ink += pathOf([[cx - r * 0.5, cy + ry * 0.5], [cx, cy + ry * 0.32], [cx + r * 0.5, cy + ry * 0.5], [cx, cy + ry * 0.44]], true);
		if (who.beard) draw(s, arc(cx, cy + 0.6, r * 0.9, ry * 0.9, 30, 150, 10), 0.9);
		draw(s, arc(cx, cy + ry * 0.36, r * 0.3, r * 0.2, 20, 160, 6), 0.7);
	});
}

// What each relative brings, held at their chest around (cx, cy).
function gift(s: Sheet, cx: number, cy: number, what: Gift, paper: P[][]): string {
	const marks: (() => void)[] = [];
	const fill = (poly: P[], colour: string) => {
		paper.push(poly);
		tint(s, poly, colour);
		marks.push(() => loop(s, poly, 0.9));
	};
	if (what === 'bread') {
		// A round flatbread with its stamped middle.
		fill(ellipse(cx, cy, 8, 6.5, 20), '#e8b86a');
		marks.push(() => loop(s, ellipse(cx, cy, 4, 3.2, 14), 0.6));
		marks.push(() => [[-1.5, -1], [1.5, -1], [0, 1], [-1.5, 1], [1.5, 1]].forEach(([x, y]) => dot(s, cx + (x ?? 0), cy + (y ?? 0), 0.4)));
	}
	if (what === 'sweets') {
		fill(box(cx - 8, cy - 4, cx + 8, cy + 5), PINK);
		marks.push(() => draw(s, [[cx, cy - 4], [cx, cy + 5]], 0.6));
		marks.push(() => draw(s, [[cx - 3, cy - 6], [cx, cy - 4], [cx + 3, cy - 6]], 0.6));
	}
	if (what === 'flowers') {
		for (const [dx, dy, c] of [[-4, -5, PINK], [1, -8, YELLOW], [5, -4, PINK], [0, -2, CREAM]] as const) fill(ellipse(cx + dx, cy + dy, 2.6, 2.4, 10), c);
		fill([[cx - 4, cy], [cx + 4, cy], [cx + 1.5, cy + 9], [cx - 1.5, cy + 9]], GREEN);
	}
	if (what === 'oranges') {
		fill([[cx - 8, cy - 3], [cx + 8, cy - 3], [cx + 7, cy + 7], [cx - 7, cy + 7]], CREAM);
		for (const dx of [-4.5, 0, 4.5]) fill(ellipse(cx + dx, cy - 4.5, 2.6, 2.4, 10), ORANGE);
	}
	if (what === 'game') {
		fill(box(cx - 8.5, cy - 5, cx + 8.5, cy + 5), BLUE);
		marks.push(() => loop(s, box(cx - 5, cy - 2.5, cx + 5, cy + 2.5), 0.5));
	}
	if (what === 'bottle') {
		fill([[cx - 2.4, cy - 2], [cx - 2.4, cy - 7], [cx - 1, cy - 9], [cx - 1, cy - 12], [cx + 1, cy - 12], [cx + 1, cy - 9], [cx + 2.4, cy - 7], [cx + 2.4, cy + 7], [cx - 2.4, cy + 7]], GREEN);
		marks.push(() => loop(s, box(cx - 2.4, cy - 2, cx + 2.4, cy + 3), 0.5));
	}
	return onAccent(s, () => marks.forEach((mark) => mark()));
}

// A standing relative on the step, 34 x 100, feet on y 96, holding what they brought.
function caller(s: Sheet, ox: number, who: Person, paper: P[][]): string {
	const at = (x: number, y: number): P => [ox + x, y];
	const cx = 17;
	const coat: P[] = [at(cx - 7, 40), at(cx + 7, 40), at(cx + 9.5, 72), at(cx - 9.5, 72)];
	const legs = [box(ox + cx - 6, 72, ox + cx - 1.5, 93), box(ox + cx + 1.5, 72, ox + cx + 6, 93)];
	const shoes = [roundRect(ox + cx - 7.5, 92, ox + cx - 1, 96, 1.6), roundRect(ox + cx + 1, 92, ox + cx + 7.5, 96, 1.6)];
	const arms: P[][] = [
		[at(cx - 6.5, 43), at(cx - 9, 54), at(cx - 3, 60)],
		[at(cx + 6.5, 43), at(cx + 9, 54), at(cx + 3, 60)],
	];
	paper.push(coat, ...legs, ...shoes);
	for (const leg of legs) tint(s, leg, '#6c6f86');
	for (const shoe of shoes) tint(s, shoe, HAIR);
	tint(s, coat, who.top);
	let marks = onAccent(s, () => {
		for (const leg of legs) loop(s, leg, 0.9);
		loop(s, coat, 1.1);
		draw(s, [at(cx, 42), at(cx, 72)], 0.5);
	});
	marks += arms.map((arm) => band(arm, 3.4, who.top)).join('');
	marks += head(s, ox + cx, 31, 6.2, who, paper);
	if (who.gift) marks += gift(s, ox + cx, 60, who.gift, paper);
	for (const side of [-1, 1]) {
		const hand = ellipse(ox + cx + side * 4.5, 61, 2, 1.8, 8);
		paper.push(hand);
		tint(s, hand, who.skin);
		marks += onAccent(s, () => loop(s, hand, 0.6));
	}
	return marks;
}

// A seated relative, 20 x 34: head and shoulders above the far edge of the table at y 34.
function bust(s: Sheet, ox: number, oy: number, who: Person, paper: P[][]): string {
	const cx = ox + 10;
	const body: P[] = [[cx - 4, oy + 23], [cx + 4, oy + 23], [cx + 9, oy + 27], [cx + 9.5, oy + 34], [cx - 9.5, oy + 34], [cx - 9, oy + 27]];
	paper.push(body);
	tint(s, body, who.top);
	const marks = onAccent(s, () => {
		loop(s, body, 1);
		draw(s, arc(cx, oy + 23.5, 3.4, 1.8, 10, 170, 6), 0.6);
	});
	return marks + head(s, cx, oy + 16, 5.6, who, paper);
}

// The front step, 80 x 150: brick wall, a blue door numbered 12, a lamp and a pot plant. The bell's plate sits at (68, 92).
function porch(): string {
	const s = sheet(9101);
	const marks: string[] = [];
	draw(s, [[-2, 146], [82, 146.4]], 1.6);
	draw(s, [[-2, 6], [82, 5.6]], 1.4);
	draw(s, [[-2, 10], [82, 9.8]], 0.8);
	// A few bricks, in courses.
	for (const [x, y] of [[4, 20], [58, 26], [64, 52], [2, 64], [60, 110], [4, 112], [66, 128], [30, 18]] as P[])
		for (let row = 0; row < 3; row++) {
			const off = row % 2 ? 6 : 0;
			draw(s, [[x + off, y + row * 6], [x + off + 11, y + row * 6]], 0.5);
			draw(s, [[x + off + 11, y + row * 6], [x + off + 11, y + row * 6 + 6]], 0.5);
		}
	// The door, its frame, the fanlight and the step.
	const door = box(15, 50, 51, 138);
	const light = [...arc(33, 50, 18, 12, 180, 360, 14)] as P[];
	dab(s, door, BLUE);
	dab(s, light, YELLOW);
	marks.push(
		onAccent(s, () => {
			loop(s, door, 1.5);
			loop(s, light, 1.2);
			for (const a of [215, 250, 290, 325]) draw(s, [[33, 50], [33 + Math.cos((a * Math.PI) / 180) * 17, 50 + Math.sin((a * Math.PI) / 180) * 11]], 0.6);
			for (const [x0, y0, x1, y1] of [[19, 56, 31, 86], [35, 56, 47, 86], [19, 92, 31, 132], [35, 92, 47, 132]]) loop(s, box(x0 ?? 0, y0 ?? 0, x1 ?? 0, y1 ?? 0), 0.8);
			loop(s, box(26, 88, 40, 91), 0.8);
			dot(s, 46, 100, 1.4);
			// The number 12.
			draw(s, [[29, 69.5], [31.2, 67.5], [31.2, 76.5]], 1.3);
			draw(s, [[34, 69.5], [35.8, 67.6], [38, 68.6], [38, 70.6], [34, 76.5], [38.6, 76.5]], 1.3);
		}),
	);
	loop(s, [[11, 138], [11, 48], ...arc(33, 50, 22, 15, 180, 360, 14), [55, 48], [55, 138]], 1.3);
	loop(s, box(6, 138, 60, 146), 1.3);
	shade(s, [[6, 142], [60, 142], [60, 146], [6, 146]], -0.9, 2.2);
	// The lamp over the bell.
	const glass = roundRect(64, 30, 72, 42, 2);
	dab(s, glass, YELLOW);
	marks.push(onAccent(s, () => loop(s, glass, 1)));
	draw(s, [[68, 26], [68, 30]], 1);
	draw(s, [[63, 30], [68, 26], [73, 30]], 1);
	// A pot plant on the pavement.
	const pot: P[] = [[64, 132], [78, 132], [76, 146], [66, 146]];
	dab(s, pot, RED);
	marks.push(onAccent(s, () => loop(s, pot, 1.1)));
	for (const [x, y] of [[64, 118], [71, 112], [77, 120], [69, 122]] as P[]) draw(s, [[71, 132], [(71 + x) / 2, (132 + y) / 2 - 2], [x, y]], 0.8);
	return finish(s, '0 0 80 150', [], marks.join(''));
}

// The brass bell push, 24 x 30.
function bell(): string {
	const s = sheet(9151);
	const plate = roundRect(5, 3, 19, 27, 3);
	const push = ellipse(12, 15, 4, 4, 16);
	tint(s, plate, YELLOW);
	tint(s, push, CREAM);
	const marks = onAccent(s, () => {
		loop(s, plate, 1.3);
		loop(s, push, 1.1);
		dot(s, 12, 6.5, 0.6);
		dot(s, 12, 23.5, 0.6);
		shade(s, [[14.5, 4], [18, 4], [18, 26], [14.5, 26]], -0.9, 2);
	});
	return finish(s, '0 0 24 30', [plate], marks);
}

// The six relatives on the step, one 34 x 100 cell each, and an empty seventh.
function callers(): string {
	const s = sheet(9201);
	const paper: P[][] = [];
	const marks = FAMILY.map((who, i) => caller(s, i * 34, who, paper)).join('');
	return finish(s, '0 0 238 100', paper, marks);
}

// The same six seated, one 20 x 34 cell each.
function seated(): string {
	const s = sheet(9301);
	const paper: P[][] = [];
	const marks = FAMILY.map((who, i) => bust(s, i * 20, 0, who, paper)).join('');
	return finish(s, '0 0 120 34', paper, marks);
}

// Seat i's middle; the table is 180 wide with eight chairs.
const seat = (i: number) => 18.25 + i * 20.5;

// The dining room, 180 x 150: the window, the lamp, a long table set for eight, and the two of you at the far end.
function dining(): string {
	const s = sheet(9401);
	const marks: string[] = [];
	const paper: P[][] = [];
	draw(s, [[-2, 140], [182, 140.4]], 1.6);
	draw(s, [[-2, 6], [182, 5.6]], 1.4);
	draw(s, [[0, 134], [180, 134]], 0.7);
	// The window with the night outside.
	const pane = box(22, 20, 60, 58);
	dab(s, pane, '#5b6c8f');
	marks.push(
		onAccent(s, () => {
			draw(s, [[41, 20], [41, 58]], 1);
			draw(s, [[22, 39], [60, 39]], 1);
		}),
	);
	loop(s, pane, 1.4);
	loop(s, box(19, 17, 63, 61), 1.1);
	s.wash += `<path fill="${CREAM}" d="${pathOf(ellipse(30, 28, 3, 3, 12), true)}"/>`;
	// A picture of the sea.
	loop(s, box(128, 22, 158, 44), 1.2);
	draw(s, [[131, 36], [137, 33], [143, 36], [149, 33], [155, 36]], 0.7);
	// The lamp over the table.
	draw(s, [[92, 6], [92, 18]], 0.9);
	const shadeTop: P[] = [[84, 26], [87, 18], [97, 18], [100, 26]];
	dab(s, shadeTop, YELLOW);
	marks.push(onAccent(s, () => loop(s, shadeTop, 1.1)));
	// Chair backs behind the table, the two of you sitting in the last two.
	for (let i = 0; i < 6; i++) {
		const back = box(seat(i) - 7, 70, seat(i) + 7, 96);
		dab(s, back, WOOD);
		marks.push(
			onAccent(s, () => {
				loop(s, back, 1);
				loop(s, box(seat(i) - 4, 74, seat(i) + 4, 80), 0.6);
			}),
		);
	}
	// The two of you at the right-hand end, in the seats nearest the kitchen.
	HOSTS.forEach((who, k) => marks.push(bust(s, seat(6 + k) - 10, 62, who, paper)));
	// The table: its top seen from a little above, the cloth, and a plate and fork at every seat.
	const top: P[] = [[8, 96], [172, 96], [176, 104], [4, 104]];
	const cloth: P[] = [[4, 104], [176, 104], [176, 118], [4, 118]];
	solid(s, top, CREAM);
	dab(s, cloth, CREAM);
	marks.push(
		onAccent(s, () => {
			loop(s, top, 1.2);
			loop(s, cloth, 1.2);
			for (let x = 12; x < 176; x += 10) draw(s, [[x, 104], [x, 118]], 0.4);
			draw(s, [[4, 111], [176, 111]], 0.4);
			for (let i = 0; i < 8; i++) {
				loop(s, ellipse(seat(i), 100, 6, 1.8, 14), 0.8);
				draw(s, [[seat(i) + 8, 98.5], [seat(i) + 8.6, 102]], 0.6);
			}
		}),
	);
	const legs = [box(10, 118, 14, 140), box(166, 118, 170, 140)];
	for (const leg of legs) dab(s, leg, WOOD);
	marks.push(onAccent(s, () => legs.forEach((leg) => loop(s, leg, 1))));
	return finish(s, '0 0 180 150', paper, marks.join(''));
}

// The kitchen, 160 x 150: the hood, tiles, the cooker with its burner lit, and the fridge with a list held up by a magnet over (104, 60) to (152, 128).
function kitchen(): string {
	const s = sheet(9501);
	const marks: string[] = [];
	draw(s, [[-2, 140], [162, 140.4]], 1.6);
	draw(s, [[-2, 6], [162, 5.6]], 1.4);
	// The hood over the hob, and a jar of spaghetti on top of the fridge.
	const hood: P[] = [[32, 6], [60, 6], [72, 22], [20, 22]];
	tint(s, hood, '#e9e2d0');
	const jar = box(104, 2, 114, 16);
	tint(s, jar, CREAM);
	marks.push(
		onAccent(s, () => {
			loop(s, hood, 1.2);
			draw(s, [[22, 19], [70, 19]], 0.6);
			loop(s, jar, 0.9);
			for (let x = 105.5; x < 113; x += 1.6) draw(s, [[x, 0.5 + (x % 2)], [x + 0.3, 15]], 0.35);
		}),
	);
	// The tiles behind the hob.
	loop(s, box(4, 50, 88, 96), 1);
	for (let y = 61.5; y < 96; y += 11.5) draw(s, [[4, y], [88, y]], 0.5);
	for (let x = 15; x < 88; x += 11) draw(s, [[x, 50], [x, 96]], 0.5);
	// The cooker, the grate and the blue flames under where the pot stands.
	const cooker = box(6, 96, 86, 140);
	const window = roundRect(16, 110, 76, 132, 3);
	solid(s, cooker, CREAM);
	dab(s, cooker, '#e9e2d0');
	const flames = [28, 36, 56, 64].map((x): P[] => [[x - 2, 95], [x, 91], [x + 2, 95]]);
	for (const flame of flames) tint(s, flame, BLUE);
	marks.push(
		onAccent(s, () => {
			loop(s, cooker, 1.4);
			draw(s, [[6, 100], [86, 100]], 0.9);
			for (const x of [18, 32, 46, 60, 74]) loop(s, ellipse(x, 104.5, 2, 2, 10), 0.7);
			loop(s, window, 1);
			shade(s, window, -0.9, 3.4);
			draw(s, [[28, 108], [64, 108]], 1.1);
			for (const flame of flames) loop(s, flame, 0.6);
			draw(s, [[12, 95.5], [80, 95.5]], 1.2);
		}),
	);
	// The fridge, its two doors and the list.
	const fridge = roundRect(92, 16, 158, 140, 5);
	dab(s, fridge, MINT);
	const note = box(98, 60, 154, 128);
	solid(s, note, CREAM);
	const magnet = ellipse(126, 61, 4, 3.4, 14);
	tint(s, magnet, RED);
	const drawing = box(130, 22, 148, 44);
	dab(s, drawing, CREAM);
	marks.push(
		onAccent(s, () => {
			loop(s, fridge, 1.6);
			draw(s, [[92, 52], [158, 52]], 1.2);
			draw(s, [[96, 22], [96, 44]], 2);
			draw(s, [[95, 58], [95, 88]], 2);
			loop(s, note, 1);
			loop(s, magnet, 1);
			// A child's drawing of the sun on the freezer door.
			loop(s, drawing, 0.8);
			loop(s, ellipse(139, 33, 4, 4, 12), 0.7);
			for (let a = 0; a < 360; a += 45) draw(s, [[139 + Math.cos((a * Math.PI) / 180) * 5.5, 33 + Math.sin((a * Math.PI) / 180) * 5.5], [139 + Math.cos((a * Math.PI) / 180) * 7.5, 33 + Math.sin((a * Math.PI) / 180) * 7.5]], 0.6);
			shade(s, [[154, 54], [157, 54], [157, 138], [154, 138]], -0.9, 3);
		}),
	);
	return finish(s, '0 0 160 150', [], marks.join(''));
}

// The pot, 60 x 74 over the hob: the rim's middle on y 40. Back: the water and the far rim.
function potBack(): string {
	const s = sheet(9601);
	const water = ellipse(30, 40.5, 22.5, 4, 22);
	tint(s, water, '#cfe3ee');
	const marks = onAccent(s, () => {
		for (const [x, y] of [[20, 40], [36, 39.5], [28, 42]] as P[]) loop(s, ellipse(x, y, 1.4, 0.8, 8), 0.5);
	});
	draw(s, arc(30, 40, 24, 4.6, 180, 360, 18), 1.4);
	return finish(s, '0 0 60 74', [], marks);
}

// Front: the red enamel body, the near rim and both handles.
function potFront(): string {
	const s = sheet(9651);
	const body: P[] = [...arc(30, 40, 24, 4.6, 0, 180, 18), [6.5, 68], [9, 72], [51, 72], [53.5, 68]];
	const handles = [roundRect(0, 44, 7, 50, 2), roundRect(53, 44, 60, 50, 2)];
	for (const handle of handles) tint(s, handle, DARK);
	dab(s, body, RED);
	const marks = onAccent(s, () => {
		loop(s, body, 1.5);
		draw(s, arc(30, 40, 24, 4.6, 0, 180, 18), 1.6);
		draw(s, arc(30, 43, 23.6, 4.6, 10, 170, 16), 0.6);
		shade(s, [[42, 46], [52, 44], [52, 68], [44, 70]], -0.9, 2.4);
	});
	return finish(s, '0 0 60 74', [body], marks);
}

// The heap of spaghetti, 60 x 40, its foot along the bottom edge, the top at y 4.
function heap(): string {
	const s = sheet(9701);
	const mound: P[] = [[3, 40], ...arc(30, 40, 27, 36, 180, 360, 40).map(([x, y], i): P => [x + Math.sin(i * 1.9) * 1.1, y + Math.cos(i * 2.3) * 1.2 - (i % 3 === 0 ? 1 : 0)]), [57, 40]];
	dab(s, mound, PASTA);
	const marks = onAccent(s, () => {
		loop(s, mound, 1.2);
		for (let i = 0; i < 11; i++) {
			const y = 9 + i * 3;
			const half = Math.sqrt(Math.max(0, 1 - ((40 - y) / 36) ** 2)) * 24;
			const pts: P[] = Array.from({ length: 9 }, (_, k) => [30 - half + (k / 8) * half * 2, y + Math.sin(k * 1.7 + i) * 1.2]);
			draw(s, pts, 0.45);
		}
	});
	return finish(s, '0 0 60 40', [mound], marks);
}

// Spaghetti hanging over the near rim and down the front of the pot, 60 x 74 like the pot.
function spill(): string {
	const strands: P[][] = [
		[[12, 38], [9, 44], [10, 52], [8, 60]],
		[[20, 40], [19, 48], [21, 56]],
		[[27, 41], [29, 50], [27, 58], [28, 66]],
		[[36, 41], [35, 47], [37, 53]],
		[[44, 39], [46, 46], [44, 54], [46, 62]],
		[[50, 37], [53, 43], [52, 50]],
	];
	const body = strands.map((strand) => band(strand, 1.6, PASTA)).join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 74">${body}</svg>`;
}

write('sh-pasta-porch', porch());
write('sh-pasta-bell', bell());
write('sh-pasta-callers', callers());
write('sh-pasta-seated', seated());
write('sh-pasta-dining', dining());
write('sh-pasta-kitchen', kitchen());
write('sh-pasta-pot-back', potBack());
write('sh-pasta-pot', potFront());
write('sh-pasta-heap', heap());
write('sh-pasta-spill', spill());
