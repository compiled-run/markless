// The rocket on a weighbridge for The state graph "a calculated value runs again only when what it reads changes": the pad with its tower, sign, deck, dial and ticket printer; three stages; the capsule with its crew; the dial's needle.
// Run from website/: node --experimental-strip-types scripts/example-art/state-graph-chain-rocket.ts
import { PINK, YELLOW, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 344 with the floor at y 302 and the deck's top at y 288. The stack stands on the deck at x 78 to 114.
const FLOOR = 302;
const DECK = 288;
const STEEL = '#b9c6d2';
const WHITE = '#f4f1ea';
const PAPER = '#fbf6ea';
export const STAGE = { width: 48, height: 56 };
export const DIAL = { x: 196, y: 56, r: 27 };

function pad(): string {
	const s = sheet(13001);
	draw(s, [[0, FLOOR], [240, FLOOR + 0.5]], 1.8);
	shade(s, box(0, FLOOR + 1.5, 240, 344), 0.6, 4);

	// The launch tower: two legs, cross braces, a platform on top and an arm reaching toward the rocket.
	for (const x of [14, 44]) draw(s, [[x, FLOOR], [x, 64]], 1.6);
	for (let y = FLOOR; y > 70; y -= 24) {
		draw(s, [[14, y], [44, y - 24]], 0.8);
		draw(s, [[44, y], [14, y - 24]], 0.8);
		draw(s, [[14, y - 24], [44, y - 24]], 1);
	}
	draw(s, [[8, 64], [50, 64]], 1.6);
	draw(s, [[44, 150], [74, 150]], 1.3);
	draw(s, [[44, 156], [70, 150]], 0.8);

	// The sign the name is written on, hung from the tower's top.
	const sign = roundRect(6, 30, 74, 56, 3);
	dab(s, sign, PAPER);
	const signInk = onAccent(s, () => {
		loop(s, sign, 1.5);
		dot(s, 11, 35, 1);
		dot(s, 69, 35, 1);
	});
	// A pencil on a string, for writing a new name.
	draw(s, [[9, 54], [5, 62], [6, 70]], 0.7);
	const pencil: P[] = [[4, 70], [8, 70], [8, 88], [6, 92], [4, 88]];
	dab(s, pencil, YELLOW);
	const pencilInk = onAccent(s, () => {
		loop(s, pencil, 1);
		draw(s, [[4, 88], [8, 88]], 0.6);
		dot(s, 6, 91.5, 0.7);
	});
	draw(s, [[18, 56], [16, 64]], 1.2);
	draw(s, [[40, 56], [42, 64]], 1.2);

	// The weighbridge deck under the stack.
	const deck: P[] = box(52, DECK, 140, FLOOR);
	dab(s, deck, STEEL);
	const deckInk = onAccent(s, () => {
		loop(s, deck, 1.6);
		for (let x = 60; x < 140; x += 10) draw(s, [[x, DECK + 2], [x - 3, FLOOR - 2]], 0.6);
	});

	// The dial on its post, and the ticket printer under it.
	const face = ellipse(DIAL.x, DIAL.y, DIAL.r, DIAL.r, 40);
	const printer = roundRect(164, 88, 228, 104, 3);
	dab(s, face, PAPER);
	dab(s, printer, STEEL);
	const dialInk = onAccent(s, () => {
		loop(s, face, 1.8);
		loop(s, ellipse(DIAL.x, DIAL.y, DIAL.r - 3, DIAL.r - 3, 36), 0.8);
		for (let k = 0; k <= 8; k++) {
			const a = ((150 + k * 30) * Math.PI) / 180;
			const [c, n] = [Math.cos(a), Math.sin(a)];
			draw(s, [[DIAL.x + c * (DIAL.r - 4), DIAL.y + n * (DIAL.r - 4)], [DIAL.x + c * (DIAL.r - (k % 2 ? 8 : 11)), DIAL.y + n * (DIAL.r - (k % 2 ? 8 : 11))]], k % 2 ? 0.7 : 1.2);
		}
		loop(s, printer, 1.4);
		draw(s, [[168, 100], [224, 100]], 1.6);
		dot(s, 222, 93, 1.4);
	});
	for (const x of [192, 200]) draw(s, [[x, 83], [x, 88]], 1.4);
	draw(s, [[196, 166], [196, FLOOR]], 1.4);
	draw(s, [[184, FLOOR], [208, FLOOR]], 2);

	// The ticket hanging out of the printer.
	const ticket: P[] = [[170, 100], [222, 100], [222, 164], [218, 166], [214, 164], [210, 166], [206, 164], [202, 166], [198, 164], [194, 166], [190, 164], [186, 166], [182, 164], [178, 166], [174, 164], [170, 166], [170, 164]];
	dab(s, ticket, PAPER);
	return finish(s, '0 0 240 344', [ticket], signInk + pencilInk + deckInk + dialInk + onAccent(s, () => loop(s, ticket, 1)));
}

type Stage = 'booster' | 'tank' | 'upper' | 'kick';
const BAND: Record<Stage, string> = { booster: RED, tank: YELLOW, upper: BLUE, kick: GREEN };

// One stage, standing, STAGE.width x STAGE.height: a white body 36 wide with its own coloured band; the booster has fins and a nozzle at its foot.
function stage(kind: Stage): string {
	const s = sheet(13101 + kind.charCodeAt(0) * 7);
	const body = box(6, 1, 42, 55);
	const band = kind === 'tank' ? box(6, 22, 42, 32) : box(6, 8, 42, 15);
	const solid: P[][] = [body];
	dab(s, body, WHITE);
	dab(s, band, BAND[kind]);
	const fins: P[][] = kind === 'booster' ? [[[6, 34], [0, 50], [0, 55], [6, 55]], [[42, 34], [48, 50], [48, 55], [42, 55]]] : [];
	for (const fin of fins) {
		dab(s, fin, PINK);
		solid.push(fin);
	}
	const marks = onAccent(s, () => {
		loop(s, body, 1.5);
		loop(s, band, 1);
		for (const fin of fins) loop(s, fin, 1.2);
		if (kind === 'tank') {
			for (const [x0, y0] of [[6, 1], [30, 44]] as P[]) shade(s, box(x0, y0, x0 + 12, y0 + 10), -0.9, 1.2);
		}
		if (kind === 'upper') for (const x of [14, 34]) loop(s, ellipse(x, 36, 2.5, 2.5, 10), 0.8);
		if (kind === 'kick') for (const y of [26, 40]) draw(s, [[6, y], [42, y]], 0.8);
		if (kind === 'booster') draw(s, [[18, 55], [30, 55]], 2.4);
		draw(s, [[6, 4], [42, 4]], 0.6);
		shade(s, box(34, 2, 41, 54), -0.9, 1.6);
	});
	return finish(s, `0 0 ${STAGE.width} ${STAGE.height}`, solid, marks);
}

// The capsule, 48 x 48: a cone with a round window, two small green crew looking out.
function capsule(): string {
	const s = sheet(13301);
	const cone: P[] = [[24, 2], [28, 8], [42, 46], [6, 46], [20, 8]];
	const glass = ellipse(24, 32, 8, 7, 20);
	dab(s, cone, WHITE);
	dab(s, glass, BLUE);
	const marks = onAccent(s, () => {
		loop(s, cone, 1.5);
		draw(s, [[9, 40], [39, 40]], 0.9);
		loop(s, glass, 1.3);
		for (const x of [20.5, 27.5]) {
			loop(s, ellipse(x, 33, 3, 3.4, 12), 0.7);
			dot(s, x - 1, 32.5, 0.6);
			dot(s, x + 1, 32.5, 0.6);
		}
		shade(s, [[28, 10], [42, 46], [36, 46], [26, 12]], -0.9, 1.5);
	});
	for (const x of [20.5, 27.5]) dab(s, ellipse(x, 33, 3, 3.4, 12), GREEN);
	return finish(s, '0 0 48 48', [cone], marks);
}

// The needle, 60 x 60 about its centre, pointing straight up; the CSS turns it.
function needle(): string {
	const s = sheet(13401);
	const marks = onAccent(s, () => {
		loop(s, [[29, 30], [30, 6], [31, 30]], 1.2);
		loop(s, ellipse(30, 30, 3, 3, 12), 1.2);
	});
	dab(s, ellipse(30, 30, 3, 3, 12), RED);
	return finish(s, '0 0 60 60', [], marks);
}

for (const kind of ['booster', 'tank', 'upper', 'kick'] as const) write(`state-graph-${kind}`, stage(kind));
write('state-graph-pad', pad());
write('state-graph-capsule', capsule());
write('state-graph-needle', needle());
