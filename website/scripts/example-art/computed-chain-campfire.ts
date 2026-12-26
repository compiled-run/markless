// The campfire for the Computed "a computed can read other computeds" sample: a camp at night, the logs, a flame that grows, a mittened hand holding a stick, and a marshmallow raw, golden and burnt.
import { PINK, YELLOW, arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The scene is 240 x 170 with the ground at y 150 and the fire's base at x 120. The marshmallow sits on the stick's tip at (124, 66).
const GROUND = 150;

function camp(): string {
	const s = sheet(9501);
	draw(s, [[0, GROUND], [240, GROUND + 0.5]], 1.8);
	shade(s, box(0, GROUND + 1.5, 240, 170), 0.6, 4);
	for (const x of [8, 82, 176, 230])
		for (const [dx, dy] of [[-2, -6], [0, -8], [2.5, -5]]) draw(s, [[x, GROUND], [x + dx, GROUND + dy]], 0.9);

	// The tent on the left, its flap tied back.
	const tent: P[] = [[10, GROUND], [42, 92], [74, GROUND]];
	dab(s, tent, GREEN);
	const tentInk = onAccent(s, () => {
		loop(s, tent, 1.8);
		draw(s, [[42, 92], [36, 120], [32, GROUND]], 1.1);
		draw(s, [[42, 92], [46, 124], [52, GROUND]], 1.1);
		shade(s, [[42, 96], [36, 120], [32, GROUND - 1], [52, GROUND - 1], [46, 124]], -0.9, 1.5);
	});
	draw(s, [[42, 92], [40, 84]], 1.2);
	draw(s, [[74, GROUND], [84, GROUND - 2]], 0.8);

	// The moon and a few stars.
	const moon: P[] = [...arc(206, 28, 13, 13, 60, 300, 16), ...arc(212, 26, 10, 12, 255, 115, 12)];
	dab(s, moon, YELLOW);
	const moonInk = onAccent(s, () => loop(s, moon, 1.3));
	for (const [x, y] of [[30, 20], [96, 12], [150, 30], [176, 8], [230, 62], [64, 50]] as P[]) {
		draw(s, [[x - 2.5, y], [x + 2.5, y]], 0.8);
		draw(s, [[x, y - 2.5], [x, y + 2.5]], 0.8);
	}

	// The stones round the fire, the back row.
	for (const [x, y, r] of [[92, 147, 6], [104, 145, 5.5], [120, 144, 6], [136, 145, 5.5], [148, 147, 6]] as const) {
		loop(s, ellipse(x, y, r * 1.3, r * 0.9, 14), 1.2);
		shade(s, ellipse(x + 2, y + 1, r * 0.9, r * 0.6, 10), -0.9, 1.6);
	}
	return finish(s, '0 0 240 170', [tent, moon], tentInk + moonInk);
}

// The logs, crossed, the front stones and the stick, all drawn over the flame.
function logs(): string {
	const s = sheet(9531);
	const log = (a: P, b: P, r: number): P[] => {
		const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
		const len = Math.hypot(dx, dy);
		const [nx, ny] = [(-dy / len) * r, (dx / len) * r];
		return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
	};
	const shapes: P[][] = [];
	for (const [a, b] of [[[94, 151], [140, 137]], [[146, 151], [100, 137]]] as [P, P][]) {
		const body = log(a, b, 5);
		shapes.push(body, ellipse(a[0], a[1], 3.4, 5, 12));
		loop(s, body, 1.5);
		loop(s, ellipse(a[0], a[1], 3.4, 5, 12), 1.2);
		draw(s, arc(a[0], a[1], 1.6, 2.4, 0, 300, 8), 0.6);
		draw(s, [[a[0] + (b[0] - a[0]) * 0.3, a[1] + (b[1] - a[1]) * 0.3 + 2], [a[0] + (b[0] - a[0]) * 0.6, a[1] + (b[1] - a[1]) * 0.6 + 2]], 0.6);
	}
	const embers = [ellipse(112, 147, 4, 2, 10), ellipse(126, 148, 3.5, 1.8, 10)];
	for (const ember of embers) dab(s, ember, RED);
	for (const [x, y, r] of [[90, 155, 6.5], [106, 157, 6], [122, 158, 6.5], [138, 157, 6], [152, 155, 6.5]] as const) {
		const stone = ellipse(x, y, r * 1.3, r * 0.85, 14);
		shapes.push(stone);
		loop(s, stone, 1.4);
		shade(s, ellipse(x + 2.5, y + 1.5, r * 0.9, r * 0.5, 10), -0.9, 1.5);
	}
	return finish(s, '0 0 240 170', shapes, stick(s));
}

// The flame, 80 x 110, standing on its base; it is scaled from there by the heat.
function flame(): string {
	const s = sheet(9561);
	const outer: P[] = [[6, 110], [4, 84], [12, 62], [16, 72], [22, 40], [30, 56], [38, 8], [46, 44], [54, 30], [58, 58], [66, 48], [74, 80], [74, 110]];
	const inner: P[] = [[18, 110], [16, 92], [24, 76], [30, 84], [40, 52], [48, 80], [56, 72], [62, 94], [62, 110]];
	dab(s, outer, RED);
	dab(s, inner, YELLOW);
	const marks = onAccent(s, () => {
		draw(s, outer, 1.5);
		draw(s, inner, 1.1);
	});
	return finish(s, '0 0 80 110', [], marks);
}

// The stick, held in a mitten coming in from the right; returns the mitten's dark marks.
function stick(s: Sheet): string {
	draw(s, [[226, 98], [180, 84], [132, 67.5]], 1.4);
	draw(s, [[226, 101], [180, 87], [134, 69.5]], 1.2);
	draw(s, [[160, 79], [154, 70], [150, 69]], 0.9);
	const mitten: P[] = [[214, 92], [224, 86], [236, 88], [242, 96], [242, 110], [232, 112], [220, 106], [212, 100]];
	const thumb: P[] = [[218, 93], [214, 86], [218, 82], [224, 86]];
	dab(s, mitten, PINK);
	dab(s, thumb, PINK);
	const marks = onAccent(s, () => {
		loop(s, thumb, 1.2);
		loop(s, mitten, 1.5);
		for (const y of [104, 107]) draw(s, [[230, y], [242, y - 1]], 0.7);
	});
	return marks;
}

// The marshmallow, 24 x 22, on the stick; its fill and marks change as it cooks.
function marshmallow(kind: 'raw' | 'golden' | 'burnt'): string {
	const s = sheet(9621);
	const body = roundRect(2, 4, 22, 20, 4);
	const fill = { raw: '#fbf6ea', golden: '#f2cf8c', burnt: '#3b302a' }[kind];
	dab(s, body, fill);
	if (kind === 'golden') for (const patch of [ellipse(8, 9, 4, 2.5, 10), ellipse(16, 15, 4.5, 2.6, 10)]) dab(s, patch, '#d49a5a');
	const marks = onAccent(s, () => {
		if (kind !== 'burnt') loop(s, body, 1.3);
		if (kind !== 'burnt') draw(s, arc(12, 6, 9, 2.4, 10, 170, 10), 0.6);
		if (kind === 'raw') draw(s, [[6, 9], [6, 14]], 0.5);
	});
	let extra = '';
	if (kind === 'burnt') {
		const char = sheet(9651);
		loop(char, body, 1.4);
		draw(char, [[6, 9], [10, 12], [8, 15]], 0.7);
		draw(char, [[15, 7], [18, 11]], 0.7);
		extra = `<path fill="#ebe2cc" d="${char.ink}"/>`;
	}
	return finish(s, '0 0 24 22', [], marks + extra);
}

// Smoke off a burnt one, and the flame it caught.
function smoke(): string {
	const s = sheet(9681);
	const lick: P[] = [[8, 40], [6, 32], [10, 26], [12, 32], [15, 24], [18, 33], [16, 40]];
	dab(s, lick, YELLOW);
	const marks = onAccent(s, () => loop(s, lick, 1));
	for (const [x, lean] of [[10, 1], [18, -1]] as P[]) draw(s, Array.from({ length: 9 }, (_, i): P => [x + Math.sin(i * 0.9) * 2.4 * lean, 24 - i * 2.8]), 0.9);
	return finish(s, '0 0 24 42', [], marks);
}

write('computed-chain-camp', camp());
write('computed-chain-logs', logs());
write('computed-chain-flame', flame());
for (const kind of ['raw', 'golden', 'burnt'] as const) write(`computed-chain-${kind}`, marshmallow(kind));
write('computed-chain-smoke', smoke());
