// The action button for the second Conditionals "@else if" round: a yard with a door and a pond, you in each spot with or without the pot, and the button's prompt for each action.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent, wave } from './computed-chain-kit.ts';
import { tick } from './conditionals-elseif2-kit.ts';

// 240 x 196: the ground at y 148, the door left, the pond right, the prompt top right; the caption sits below y 172.
const VIEW = '0 0 240 196';
const GROUND = 148;
const WOOD = '#e3c08d';
const CLAY = '#e7a77f';
const SPOT = { door: 64, field: 122, pond: 194 } as const;
type Spot = keyof typeof SPOT;

function yard(): string {
	const s = sheet(9101);
	draw(s, [[0, GROUND], [150, GROUND + 0.5]], 1.8);
	shade(s, box(0, GROUND + 1.5, 150, 170), 0.6, 4.2);
	for (const x of [92, 110, 140]) draw(s, [[x, GROUND - 1], [x + 2, GROUND - 7], [x + 4, GROUND - 1], [x + 7, GROUND - 6]], 0.8);

	// A stone wall with a wooden door.
	const wall: P[] = [[0, GROUND], [0, 56], [44, 52], [46, GROUND]];
	loop(s, wall, 1.4);
	for (const y of [72, 92, 112, 132]) draw(s, [[0, y], [45, y - 1]], 0.9);
	for (const [x, y] of [[14, 56], [30, 74], [10, 94], [26, 114], [12, 132]] as P[]) draw(s, [[x, y], [x + 0.5, y + 16]], 0.8);
	const door: P[] = [[14, GROUND], [14, 96], ...arc(26, 96, 12, 12, 180, 360, 10), [38, GROUND]];
	dab(s, door, WOOD);
	const doorInk = onAccent(s, () => {
		loop(s, door, 1.4);
		for (const x of [22, 30]) draw(s, [[x, GROUND - 1], [x, 88]], 0.8);
		dot(s, 34, 124, 1.4);
		shade(s, [[15, GROUND - 1], [15, 100], [20, 100], [20, GROUND - 1]], -0.9, 2.2);
	});

	// The pond: a bank, water lines and reeds.
	const pond: P[] = [[150, GROUND], [240, GROUND], [240, 170], [150, 170]];
	dab(s, pond, BLUE);
	const water = onAccent(s, () => {
		draw(s, [[146, GROUND - 2], [152, GROUND], [240, GROUND]], 1.5);
		for (const [y, x0] of [[154, 158], [161, 166], [167, 156]] as const) draw(s, wave(x0, x0 + 60, y, 1.4, 14), 0.8);
		draw(s, [[150, 170], [240, 170]], 1.1);
	});
	for (const x of [226, 232]) {
		draw(s, [[x, GROUND], [x - 2, 112]], 1.1);
		loop(s, ellipse(x - 2, 110, 2.4, 6, 10), 1);
	}

	// A tree and a cloud behind.
	loop(s, ellipse(98, 76, 20, 17, 26), 1.3);
	shade(s, ellipse(104, 80, 13, 11, 16), -0.9, 2.6);
	draw(s, [[94, GROUND], [95, 92]], 1.6);
	draw(s, [[102, GROUND], [100, 92]], 1.4);
	const cloud: P[] = [[52, 34], ...arc(62, 30, 9, 8, 150, 270, 6), ...arc(76, 24, 12, 11, 200, 340, 8), ...arc(92, 30, 9, 8, 270, 390, 6), [100, 34]];
	loop(s, cloud, 1.1);

	// The prompt's frame, top right.
	const frame = roundRect(150, 8, 232, 56, 10);
	loop(s, frame, 1.4);
	return finish(s, VIEW, [frame, cloud], doorInk + water);
}

// You, front-on: a cap, a tunic, boots; in the pond the water hides your legs; with the pot it is held over your head.
function hero(at: Spot, holding: boolean, seed: number): string {
	const s = sheet(seed);
	const cx = SPOT[at];
	const wet = at === 'pond';
	const foot = wet ? GROUND + 12 : GROUND;
	const tunic: P[] = [[cx - 10, foot - 40], [cx + 10, foot - 40], [cx + 14, foot - 16], [cx - 14, foot - 16]];
	dab(s, tunic, GREEN);
	const cloth = onAccent(s, () => {
		loop(s, tunic, 1.4);
		draw(s, [[cx - 12, foot - 24], [cx + 12, foot - 24]], 1.1);
		shade(s, [[cx + 4, foot - 39], [cx + 10, foot - 40], [cx + 14, foot - 16], [cx + 6, foot - 16]], -0.9, 2.4);
	});
	if (!wet)
		for (const side of [-1, 1]) {
			draw(s, [[cx + side * 5, foot - 16], [cx + side * 5, foot - 4]], 1.3);
			loop(s, [[cx + side * 2, foot - 5], [cx + side * 10, foot - 5], [cx + side * 10, foot], [cx + side * 2, foot]], 1.2);
		}
	else for (const [y, w] of [[foot - 16, 18], [foot - 12, 12]] as const) draw(s, wave(cx - w, cx + w, y, 1, 8), 1);

	const hy = foot - 52;
	loop(s, ellipse(cx, hy, 10, 11, 24), 1.4);
	const cap: P[] = [[cx - 11, hy - 3], [cx - 6, hy - 14], [cx + 8, hy - 15], [cx + 22, hy - 24], [cx + 12, hy - 8], [cx + 11, hy - 3]];
	dab(s, cap, GREEN);
	const capInk = onAccent(s, () => loop(s, cap, 1.2));
	for (const side of [-1, 1]) dot(s, cx + side * 4, hy, 1.2);
	draw(s, arc(cx, hy + 3, 4, 3, 20, 160, 6), 1);

	let pot = '';
	if (holding) {
		draw(s, [[cx - 10, foot - 38], [cx - 14, hy - 8], [cx - 10, hy - 18]], 1.3);
		draw(s, [[cx + 10, foot - 38], [cx + 14, hy - 8], [cx + 10, hy - 18]], 1.3);
		pot = clayPot(s, cx, hy - 28);
	} else {
		draw(s, [[cx - 10, foot - 38], [cx - 16, foot - 24]], 1.3);
		draw(s, [[cx + 10, foot - 38], [cx + 16, foot - 24]], 1.3);
	}
	return finish(s, VIEW, [ellipse(cx, hy, 10, 11, 24)], cloth + capInk + pot);
}

// A round clay pot centred on (x, y), about 22 wide; its marks sit on the clay.
function clayPot(s: Sheet, x: number, y: number): string {
	const body: P[] = [[x - 6, y - 10], [x + 6, y - 10], ...arc(x, y + 1, 11, 10, -60, 240, 16)];
	dab(s, body, CLAY);
	return onAccent(s, () => {
		loop(s, body, 1.3);
		loop(s, ellipse(x, y - 10, 7, 2.2, 12), 1.1);
		draw(s, wave(x - 9, x + 9, y + 1, 1.2, 6), 0.8);
		shade(s, arc(x, y + 1, 11, 10, -40, 60, 8).concat([[x + 4, y + 4]]), -0.9, 2);
	});
}

function groundPot(): string {
	const s = sheet(9171);
	const marks = clayPot(s, 84, GROUND - 10);
	return finish(s, VIEW, [], marks);
}

type Action = 'open' | 'throw' | 'swim' | 'jump';

// The prompt: a round A button and what it would do, in the frame top right.
function prompt(action: Action, seed: number): string {
	const s = sheet(seed);
	const button = ellipse(170, 32, 12, 12, 22);
	dab(s, button, PINK);
	const face = onAccent(s, () => {
		loop(s, button, 1.4);
		draw(s, [[165, 39], [170, 24], [175, 39]], 1.3);
		draw(s, [[167, 34], [173, 34]], 1.1);
	});
	draw(s, [[186, 32], [194, 32]], 1.1);
	draw(s, [[191, 29], [194, 32], [191, 35]], 1.1);
	let icon = '';
	if (action === 'open') {
		const leaf: P[] = [[204, 48], [204, 18], [214, 22], [214, 46]];
		loop(s, [[202, 48], [202, 16], [222, 16], [222, 48]], 1.2);
		dab(s, leaf, WOOD);
		icon = onAccent(s, () => loop(s, leaf, 1.2));
		dab(s, [[215, 18], [221, 18], [221, 46], [215, 46]], YELLOW);
	}
	if (action === 'throw') {
		icon = clayPot(s, 222, 40);
		draw(s, [[204, 46], ...arc(214, 30, 14, 16, 200, 290, 8)], 1);
		draw(s, [[216, 12], [220, 15], [215, 17]], 1);
	}
	if (action === 'swim') {
		for (const y of [30, 40]) draw(s, wave(202, 228, y, 1.6, 10), 1.2);
		draw(s, [[206, 30], ...arc(214, 28, 8, 10, 200, 340, 8)], 1.2);
	}
	if (action === 'jump') {
		draw(s, [[202, 46], ...arc(214, 46, 12, 30, 180, 360, 12)], 1.2);
		draw(s, [[222, 40], [226, 46], [228, 39]], 1.2);
		draw(s, [[200, 48], [228, 48]], 1);
	}
	return finish(s, VIEW, [], face + icon);
}

// The three things the game asks about, 40 x 40 each.
function iconDoor(): string {
	const s = sheet(9301);
	const door: P[] = [[10, 36], [10, 14], ...arc(20, 14, 10, 10, 180, 360, 10), [30, 36]];
	dab(s, door, WOOD);
	return finish(s, '0 0 40 40', [], onAccent(s, () => {
		loop(s, door, 1.4);
		draw(s, [[20, 35], [20, 8]], 0.8);
		dot(s, 26, 24, 1.3);
	}));
}

function iconPot(): string {
	const s = sheet(9331);
	return finish(s, '0 0 40 40', [], clayPot(s, 20, 23));
}

function iconPond(): string {
	const s = sheet(9361);
	const water = ellipse(20, 26, 16, 9, 22);
	dab(s, water, BLUE);
	return finish(s, '0 0 40 40', [], onAccent(s, () => {
		loop(s, water, 1.3);
		draw(s, wave(9, 31, 26, 1.2, 8), 0.9);
		draw(s, [[30, 22], [31, 6]], 1);
		loop(s, ellipse(31, 6, 1.8, 4, 8), 0.9);
	}));
}

write('elseif2-action-yard', yard());
write('elseif2-action-pot', groundPot());
for (const [i, at] of (['door', 'field', 'pond'] as const).entries()) {
	write(`elseif2-action-${at}`, hero(at, false, 9201 + i * 10));
	write(`elseif2-action-${at}-pot`, hero(at, true, 9241 + i * 10));
}
for (const [i, action] of (['open', 'throw', 'swim', 'jump'] as const).entries()) write(`elseif2-action-${action}`, prompt(action, 9401 + i * 10));
write('elseif2-action-door-icon', iconDoor());
write('elseif2-action-pot-icon', iconPot());
write('elseif2-action-pond-icon', iconPond());
tick('elseif2-action', 9491);
