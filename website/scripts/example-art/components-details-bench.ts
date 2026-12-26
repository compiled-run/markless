// The sign painter's samples for the Components "give each use its own details" take: a shop window ready for gold leaf, a neon backing board on its chains with the transformer, a chalkboard with its tray, and the order slip.
import { draw, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';

const WOOD = '#e2b47c';
const PAPER = '#fbf6ea';
const BACKING = '#2b2824';
const SLATE = '#2e3a33';

const ring = (s: Sheet, pts: P[], w = 0.9) => draw(s, [...pts, pts[0] ?? [0, 0]], w);
const fill = (s: Sheet, poly: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" d="${pathOf(poly, true)}"/>`);

// The shop window, 220 x 64: a painted frame round the glass, a few streaks on the glass.
function glass(): string {
	const s = sheet(9101);
	const frame = box(0, 0, 220, 64);
	const pane = box(7, 7, 213, 57);
	s.wash += `<path fill="${WOOD}" fill-rule="evenodd" d="${pathOf(frame, true)}${pathOf(pane, true)}"/>`;
	const marks = onAccent(s, () => {
		ring(s, frame, 1.4);
		ring(s, pane, 1.1);
		for (const [a, b] of [[[0, 0], [7, 7]], [[220, 0], [213, 7]], [[0, 64], [7, 57]], [[220, 64], [213, 57]]] as [P, P][]) draw(s, [a, b], 0.7);
	});
	for (const [x, l] of [[176, 16], [186, 26], [196, 12]] as P[]) draw(s, [[x, 11], [x + l * 0.5, 11 + l]], 0.5);
	draw(s, [[14, 50], [22, 44]], 0.5);
	return finish(s, '0 0 220 64', [pane], marks);
}

// The neon's backing board, 220 x 64: hung on two chains, the transformer box at its right end.
function tube(): string {
	const s = sheet(9201);
	const board = box(8, 12, 196, 62);
	const transformer = box(200, 38, 216, 58);
	fill(s, board, BACKING);
	for (const x of [30, 174]) {
		for (let y = 0; y < 12; y += 3) ring(s, ellipse(x, y + 1.5, 1.4, 1.9, 8), 0.6);
	}
	ring(s, board, 1.3);
	ring(s, transformer, 1.2);
	shade(s, transformer, -0.9, 1.6);
	draw(s, [[196, 50], [200, 50]], 1.1);
	draw(s, [[208, 58], [208, 62], [214, 64]], 1);
	return finish(s, '0 0 220 64', [transformer]);
}

// The chalkboard, 220 x 64: a wooden frame, the slate, the tray with a stick of chalk.
function board(): string {
	const s = sheet(9301);
	const frame = box(0, 0, 220, 56);
	const slate = box(6, 6, 214, 50);
	const tray = box(4, 56, 216, 62);
	const chalk = box(160, 52.5, 176, 55.5);
	fill(s, frame, WOOD);
	fill(s, tray, WOOD);
	fill(s, slate, SLATE);
	fill(s, chalk, PAPER);
	const marks = onAccent(s, () => {
		ring(s, frame, 1.4);
		ring(s, tray, 1.1);
		ring(s, chalk, 0.7);
	});
	ring(s, slate, 0.9);
	const smudge = sheet(9351);
	draw(smudge, [[24, 40], [60, 38], [90, 42]], 2);
	draw(smudge, [[150, 18], [190, 15]], 1.6);
	return finish(s, '0 0 220 64', [], marks + `<path fill="#ebe2cc" opacity=".18" d="${smudge.ink}"/>`);
}

// The order slip, 220 x 34: torn at the top, one ruled line to write on.
function slip(): string {
	const s = sheet(9401);
	const torn: P[] = [[4, 34], [4, 4]];
	for (let x = 4; x <= 216; x += 6) torn.push([x, 2 + ((x / 6) % 2) * 2.5]);
	torn.push([216, 34]);
	fill(s, torn, PAPER);
	const marks = onAccent(s, () => {
		draw(s, torn, 1.2);
		draw(s, [[216, 34], [4, 34]], 1.2);
		draw(s, [[86, 27], [206, 27]], 0.6);
	});
	return finish(s, '0 0 220 36', [], marks);
}

write('components-details-glass', glass());
write('components-details-tube', tube());
write('components-details-board', board());
write('components-details-slip', slip());
