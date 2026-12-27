// A game's debug view for the Shared page's "read from any component" example: a little house built of flat faces for CSS 3D, each face shaded and as a wireframe of triangles, a ground grid with axes, a sun gizmo, a minimap and the panel's frame.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-space-panel.ts
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, part } from './shared-kit.ts';

const WALL = '#f6dcc4';
const ROOF = '#e9a08c';
const DOOR = '#c99a6e';
const GLASS = '#bfd7ee';

// A face drawn twice side by side, `w` x `h` each: shaded on the left, its wireframe of triangles on the right.
function face(seed: number, w: number, h: number, outline: P[], tris: [P, P, P][], shaded: (s: Sheet) => void): string {
	const s = sheet(seed);
	const marks = part(s, () => {
		dab(s, outline, WALL);
		shaded(s);
		loop(s, outline, 1.5);
	});
	const wire = outline.map(([x, y]): P => [x + w, y]);
	loop(s, wire, 1.1);
	for (const tri of tris) draw(s, [...tri.map(([x, y]): P => [x + w, y]), [tri[0][0] + w, tri[0][1]]], 0.5);
	for (const [x, y] of outline) dot(s, x + w, y, 1.4);
	return finish(s, `0 0 ${w * 2} ${h}`, [outline], marks);
}

// The gable end, 60 x 58: a wall with a door under a triangle.
function front(): string {
	const outline: P[] = [[1, 57], [1, 22], [30, 1], [59, 22], [59, 57]];
	return face(8101, 60, 58, outline, [[[1, 57], [1, 22], [59, 57]], [[1, 22], [59, 22], [59, 57]], [[1, 22], [30, 1], [59, 22]]], (s) => {
		const door = roundRect(22, 30, 38, 57, 6);
		dab(s, door, DOOR);
		loop(s, door, 1.2);
		dot(s, 34, 44, 1.1);
		const round = ellipse(30, 15, 4, 4, 14);
		dab(s, round, GLASS);
		loop(s, round, 1);
		for (const y of [27, 52]) draw(s, [[4, y], [18, y]], 0.5);
	});
}

// A long wall, 44 x 36, with a window.
function side(): string {
	const outline: P[] = [[1, 35], [1, 1], [43, 1], [43, 35]];
	return face(8201, 44, 36, outline, [[[1, 35], [1, 1], [43, 35]], [[1, 1], [43, 1], [43, 35]]], (s) => {
		const pane = box(14, 9, 30, 23);
		dab(s, pane, GLASS);
		loop(s, pane, 1.2);
		draw(s, [[22, 9], [22, 23]], 0.8);
		draw(s, [[14, 16], [30, 16]], 0.8);
		const box2 = box(12, 23, 32, 28);
		dab(s, box2, GREEN);
		loop(s, box2, 1);
		for (const y of [6, 31]) draw(s, [[36, y], [41, y]], 0.5);
	});
}

// A slope of the roof, 40 x 50, the ridge down its left edge.
function roof(): string {
	const s = sheet(8301);
	const outline: P[] = [[1, 49], [1, 1], [39, 1], [39, 49]];
	const marks = part(s, () => {
		dab(s, outline, ROOF);
		for (let x = 9; x < 39; x += 8) draw(s, [[x, 2], [x, 48]], 0.7);
		for (let x = 1; x < 39; x += 8) for (let y = (x - 1) % 16 ? 6 : 12; y < 48; y += 12) draw(s, [[x, y], [x + 8, y]], 0.6);
		loop(s, outline, 1.5);
	});
	loop(s, outline.map(([x, y]): P => [x + 40, y]), 1.1);
	draw(s, [[41, 49], [79, 1]], 0.5);
	for (const [x, y] of outline) dot(s, x + 40, y, 1.4);
	return finish(s, '0 0 80 50', [outline], marks);
}

// The ground, 160 x 160 seen from above: a grid with the red and blue axes from its centre.
function grid(): string {
	const s = sheet(8401);
	for (let i = 0; i <= 8; i++) {
		const at = i * 20;
		draw(s, [[0, at], [160, at]], i === 4 ? 0.8 : 0.45);
		draw(s, [[at, 0], [at, 160]], i === 4 ? 0.8 : 0.45);
	}
	const marks = part(s, () => {
		for (const [colour, end, head] of [[RED, [150, 80], [[143, 76], [150, 80], [143, 84]]], [BLUE, [80, 150], [[76, 143], [80, 150], [84, 143]]]] as [string, P, P[]][]) {
			const shaft: P[] = [[80, 78.6], [end[0], end[1] - (end[0] === 80 ? 0 : 1.4)], [end[0] + (end[0] === 80 ? 1.4 : 0), end[1] + (end[0] === 80 ? 0 : 1.4)], [80 + (end[0] === 80 ? 1.4 : 0), 81.4]];
			dab(s, shaft, colour);
			dab(s, head.concat([head[0]!]), colour);
			draw(s, [[80, 80], end], 0.9);
			draw(s, head, 0.9);
		}
	});
	return finish(s, '0 0 160 160', [], marks);
}

// The house's shadow on the ground, 70 x 70, falling to the right of its centre.
function shadow(): string {
	const s = sheet(8451);
	shade(s, [[33, 16], [56, 18], [69, 28], [69, 42], [56, 52], [33, 54]], 0.9, 1.5);
	shade(s, [[36, 20], [60, 22], [66, 35], [60, 48], [36, 50]], -0.7, 2.2);
	return finish(s, '0 0 70 70', [], '');
}

// The sun gizmo, 24 x 24.
function sun(): string {
	const s = sheet(8501);
	const disc = ellipse(12, 12, 6, 6, 18);
	const marks = part(s, () => {
		dab(s, disc, YELLOW);
		loop(s, disc, 1.2);
	});
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * Math.PI * 2;
		draw(s, [[12 + Math.cos(a) * 8.5, 12 + Math.sin(a) * 8.5], [12 + Math.cos(a) * 11, 12 + Math.sin(a) * 11]], 1);
	}
	return finish(s, '0 0 24 24', [], marks);
}

// The minimap, 60 x 60: its frame and grid; the house and the sun are their own marks.
function minimap(): string {
	const s = sheet(8601);
	const frame = roundRect(1, 1, 59, 59, 4);
	for (let i = 1; i < 4; i++) {
		draw(s, [[3, i * 15], [57, i * 15]], 0.4);
		draw(s, [[i * 15, 3], [i * 15, 57]], 0.4);
	}
	loop(s, frame, 1.5);
	draw(s, arc(30, 30, 22, 22, 0, 360, 40), 0.5);
	const eye: P[] = [[26, 56], [30, 50], [34, 56]];
	dab(s, eye, '#8a8a8a');
	loop(s, eye, 1);
	return finish(s, '0 0 60 60', [frame], '');
}

function mapHouse(): string {
	const s = sheet(8651);
	const body = box(1, 1, 15, 11);
	const marks = part(s, () => {
		dab(s, body, ROOF);
		loop(s, body, 1.1);
		draw(s, [[8, 1], [8, 11]], 0.7);
	});
	return finish(s, '0 0 16 12', [], marks);
}

function mapSun(): string {
	const s = sheet(8671);
	const disc = ellipse(5, 5, 3.6, 3.6, 12);
	const marks = part(s, () => {
		dab(s, disc, YELLOW);
		loop(s, disc, 0.9);
	});
	return finish(s, '0 0 10 10', [], marks);
}

// The title bar's grip, 10 x 14: two columns of dots to drag the panel by.
function grip(): string {
	const s = sheet(8721);
	for (const x of [3, 7]) for (const y of [3, 7, 11]) dot(s, x, y, 1.1);
	return finish(s, '0 0 10 14', [], '');
}

// A tile of ink hatching laid over a face turned from the sun, 16 x 16.
function hatching(): string {
	const s = sheet(8801);
	const marks = part(s, () => {
		for (let i = -16; i < 32; i += 4) draw(s, [[i, 16], [i + 16, 0]], 0.6);
	});
	return finish(s, '0 0 16 16', [], marks);
}

write('shared-space-panel-front', front());
write('shared-space-panel-side', side());
write('shared-space-panel-roof', roof());
write('shared-space-panel-grid', grid());
write('shared-space-panel-shadow', shadow());
write('shared-space-panel-sun', sun());
write('shared-space-panel-minimap', minimap());
write('shared-space-panel-map-house', mapHouse());
write('shared-space-panel-map-sun', mapSun());
write('shared-space-panel-grip', grip());
write('shared-space-panel-hatch', hatching());
