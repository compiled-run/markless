// The pinball table for the Elements "read where it really is" sample, drawn from the playground's own field.ts so the ball touches what it bounces off.
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PINK, YELLOW, arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// The table's numbers live in the playground's field.ts tab; read them from the trial page, the one source.
const page = readFileSync(new URL('../../pages/_elements-measure-2.mdx', import.meta.url), 'utf8');
const fence = page.match(/```ts title="field\.ts"\n([\s\S]*?)\n```/);
if (!fence?.[1]) throw new Error('field.ts not found in _elements-measure-2.mdx');
const file = join(mkdtempSync(join(tmpdir(), 'el-table-')), 'field.ts');
writeFileSync(file, fence[1]);
type Point = readonly [number, number];
type Field = {
	walls: Point[][];
	slings: [Point, Point][];
	gate: [Point, Point];
	bumpers: { x: number; y: number; r: number }[];
	flippers: { left: { length: number } };
	pivotRadius: number;
	tipRadius: number;
	lane: { left: number; right: number };
};
const field = (await import(file)) as Field;

// The scene is 240 x 340: the backglass strip, then the playfield down to the lockdown bar at y 296.
const W = 240;
const MID = 108;
const FRONT = 296;
const STEEL = '#c9ccd2';
const WOOD = '#e8c79a';
const pts = (line: readonly Point[]): P[] => line.map(([x, y]) => [x, y]);

function table(): string {
	const s = sheet(5101);
	const marks: string[] = [];

	// The backglass strip: a score reel window between the award light and the ball in play.
	loop(s, roundRect(2, 2, W - 2, 42, 5), 1.6);
	for (const [x0, x1] of [[10, 70], [78, 162], [170, 230]] as const) loop(s, roundRect(x0, 9, x1, 35, 3), 1.2);
	for (let x = 92; x < 162; x += 14) draw(s, [[x, 10], [x, 34]], 0.5);

	// The cabinet's side rails, in wood, with a flipper button on each.
	for (const [x0, x1] of [[0, 18], [W - 18, W]] as const) {
		const rail = box(x0, 46, x1, FRONT);
		dab(s, rail, WOOD);
		marks.push(onAccent(s, () => {
			loop(s, rail, 1.5);
			for (const y of [150, 210]) draw(s, [[x0 + 3, y], [x0 + 6, y + 30], [x0 + 4, y + 50]], 0.6);
		}));
	}
	for (const x of [9, W - 9]) {
		const cap = ellipse(x, 262, 7.5, 7.5, 18);
		dab(s, cap, RED);
		marks.push(onAccent(s, () => {
			loop(s, cap, 1.4);
			draw(s, arc(x, 262, 4.5, 4.5, 200, 290, 6), 0.7);
		}));
	}

	// Every wall the ball bounces off, exactly where the physics has it, and the solid corners above the arch.
	const [outline, ...rest] = field.walls;
	if (!outline) throw new Error('no outer wall');
	const arch = pts(outline).filter(([, y]) => y < 132);
	shade(s, [[18, 46], [W - 18, 46], ...arch.slice().reverse()], 0.6, 3.2);
	draw(s, pts(outline), 1.8);
	for (const line of rest) draw(s, pts(line), 1.5);
	for (const line of rest.slice(0, 4)) {
		const end = line[line.length - 1];
		if (end) loop(s, ellipse(end[0], end[1], 2.2, 2.2, 10), 1);
	}
	draw(s, pts(field.gate), 0.9);

	// The rollovers in the top lanes, lit.
	for (const x of [100, 128]) {
		const insert = ellipse(x, 74, 5, 3.4, 14);
		dab(s, insert, YELLOW);
		marks.push(onAccent(s, () => loop(s, insert, 1)));
	}

	// The pop bumpers: a skirt the size the ball meets, a coloured cap and the ring on top.
	field.bumpers.forEach(({ x, y, r }, i) => {
		loop(s, ellipse(x, y, r, r, 30), 1.4);
		shade(s, arc(x, y, r, r, 10, 170, 12).concat(arc(x, y, r - 4, r - 4, 170, 10, 12)), -0.9, 2);
		const cap = ellipse(x, y, r - 4, r - 4, 26);
		dab(s, cap, [PINK, YELLOW, BLUE][i] ?? PINK);
		marks.push(onAccent(s, () => {
			loop(s, cap, 1.4);
			loop(s, ellipse(x, y, 5, 5, 16), 1);
		}));
	});

	// The slingshots: steel bodies, the red rubber on the face that kicks.
	for (const [a, b] of field.slings) {
		const body = field.walls.find((line) => line.length === 3 && line[0]?.[0] === a[0] && line[0]?.[1] === a[1]);
		if (body) dab(s, pts(body), STEEL);
		const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
		const length = Math.hypot(dx, dy);
		const side = a[0] < MID ? 1 : -1;
		const [nx, ny] = [(dy / length) * side * 2.4, (-dx / length) * side * 2.4];
		dab(s, [[a[0], a[1]], [b[0], b[1]], [b[0] + nx, b[1] - Math.abs(ny)], [a[0] + nx, a[1] - Math.abs(ny)]], RED);
		if (body) marks.push(onAccent(s, () => loop(s, pts(body), 1.3)));
	}

	// Three arrows up the middle, pointing at the bumpers; the nearest one lit.
	for (const y of [200, 214, 228]) {
		const arrow: P[] = [[MID, y - 6], [MID + 6, y + 3], [MID - 6, y + 3]];
		if (y !== 228) loop(s, arrow, 1);
		else {
			dab(s, arrow, YELLOW);
			marks.push(onAccent(s, () => loop(s, arrow, 1)));
		}
	}

	// The apron below the flippers, its two cards, and the drain between them.
	shade(s, [[58, 268], [96, 292], [96, FRONT], [32, FRONT], [32, 270]], 0.5, 3.6);
	shade(s, [[158, 268], [120, 292], [120, FRONT], [184, FRONT], [184, 270]], 0.5, 3.6);
	// The solid corners where the side walls turn into the inlanes.
	shade(s, [[18, 166], [32, 196], [32, FRONT], [18, FRONT]], 0.5, 3.6);
	shade(s, [[198, 166], [184, 196], [184, FRONT], [198, FRONT]], 0.5, 3.6);
	shade(s, [[96, 292], [120, 292], [120, FRONT], [96, FRONT]], -0.6, 1.4);

	// The lockdown bar, the front of the cabinet and the plunger's housing.
	draw(s, [[0, FRONT], [W, FRONT + 0.5]], 2);
	draw(s, [[0, FRONT + 4], [W, FRONT + 4.5]], 0.9);
	shade(s, box(0, FRONT + 6, W, 340), 0.6, 4.5);
	loop(s, roundRect(field.lane.left - 2, FRONT + 4, field.lane.right + 2, FRONT + 10, 2), 1.2);

	return finish(s, `0 0 ${W} 340`, [], marks.join(''));
}

// The plunger, 60 x 60 from (180, 280): its tip in the lane, the spring, the rod through the front and the knob; it all moves down as it is pulled.
function plunger(): string {
	const s = sheet(5141);
	const tip = roundRect(19, 2, 41, 6, 1);
	dab(s, tip, STEEL);
	draw(s, Array.from({ length: 9 }, (_, i): P => [30 + (i % 2 ? 5 : -5), 6 + i * 1.3]), 0.9);
	const rod = box(28, 16, 32, 38);
	const knob = ellipse(30, 44, 15, 8, 24);
	dab(s, rod, STEEL);
	dab(s, knob, RED);
	const marks = onAccent(s, () => {
		loop(s, tip, 1.1);
		loop(s, rod, 1);
		loop(s, knob, 1.6);
		draw(s, arc(30, 44, 10, 4.5, 200, 300, 8), 0.8);
	});
	return finish(s, '0 0 60 60', [], marks);
}

// A flipper drawn four times over from field.ts: pivot radius, length and tip radius; the red rubber all round it.
function flipper(): string {
	const k = 4;
	const [r0, r1, length] = [field.pivotRadius * k, field.tipRadius * k, field.flippers.left.length * k];
	const [px, py] = [r0, r0];
	const shape = (grow: number): P[] => [
		...arc(px, py, r0 + grow, r0 + grow, 90, 270, 18),
		...arc(px + length, py, r1 + grow, r1 + grow, 270, 450, 12),
	];
	const s = sheet(5161);
	dab(s, shape(0), RED);
	dab(s, shape(-5), '#fbf6ea');
	const marks = onAccent(s, () => {
		loop(s, shape(0), 3);
		loop(s, shape(-5), 1.6);
		loop(s, ellipse(px, py, 9, 9, 14), 2.4);
	});
	return finish(s, `0 0 ${px + length + r1} ${r0 * 2}`, [], marks);
}

// The steel ball drawn four times over, 48 x 48, lit from the top left.
function ball(): string {
	const s = sheet(5181);
	const body = ellipse(24, 24, 20, 20, 28);
	dab(s, body, STEEL);
	dab(s, ellipse(17, 16, 6, 4.5, 14), '#ffffff');
	const marks = onAccent(s, () => {
		loop(s, body, 3);
		shade(s, arc(24, 24, 19, 19, -20, 120, 12).concat([[24, 30]]), -0.9, 3.4);
	});
	return finish(s, '0 0 48 48', [], marks);
}

// The flash round a bumper that has just been hit, 36 x 36.
function glow(): string {
	const s = sheet(5191);
	const ring = ellipse(18, 18, 16.5, 16.5, 30);
	dab(s, ring, YELLOW);
	dab(s, ellipse(18, 18, 13, 13, 26), '#fff6c8');
	for (let a = 0; a < 360; a += 45) draw(s, arc(18, 18, 17.5, 17.5, a, a + 18, 4), 1);
	return finish(s, '0 0 36 36', [], '');
}

write('el-table-field', table());
write('el-table-flipper', flipper());
write('el-table-plunger', plunger());
write('el-table-ball', ball());
write('el-table-glow', glow());
