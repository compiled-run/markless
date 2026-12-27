// Ink for six address strips over a routed playground's result: a window bar, a hanging tag, a strip of tape, a sign plate, a pencil and a writing line.
import { ellipse, jitter, roundRect } from '../ink/desk.ts';
import { hatch, line, outline, type P, pathOf, wash } from '../ink/ink.ts';

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [
	[x0, y0],
	[x1, y0],
	[x1, y1],
	[x0, y1],
];

/** The top of a little paper browser window, 330 x 40: rounded top, three dots and an address pill. */
function windowBar(seed: number) {
	const top: P[] = [[2, 40], ...roundRect(2, 2, 328, 60, 10).slice(18, 24), ...roundRect(2, 2, 328, 60, 10).slice(0, 6), [328, 40]];
	const pill = jitter(roundRect(50, 8, 320, 32, 11, 5), seed, 0.6);
	const dots = [14, 26, 38].map((x, i) => ellipse(x, 20, 3.4, 3.4, 12).map(([px, py]): P => [px + (i - 1) * 0.2, py]));
	return {
		face: pathOf([...top, [328, 40], [2, 40]], true),
		pill: pathOf(pill, true),
		ink:
			line(top, { w: 1.8, heavy: 0.6, centre: [165, 40], seed: seed + 1, over: 1 }) +
			line([[1, 39.5], [329, 40.5]], { w: 1.3, seed: seed + 2, over: 1.5 }) +
			outline(pill, { w: 1.1, heavy: 0.8, centre: [185, 20], seed: seed + 3 }) +
			dots.map((dot, i) => outline(jitter(dot, seed + 10 + i, 0.4), { w: 0.9, seed: seed + 20 + i })).join(''),
		shade: hatch(box(4, 30, 48, 39), 0.95, 2.4, seed + 4, { cluster: 4, skip: 0.3, trim: 0.5 }),
	};
}

/** The window's sides and bottom, drawn tall and stretched to the scene. */
function windowFrame(seed: number) {
	const left: P[] = [[3, 0], [2.6, 120], [3.2, 240], [3, 400]];
	const right: P[] = [[327, 0], [327.4, 140], [326.8, 280], [327, 400]];
	return {
		left: line(left, { w: 1.7, seed: seed, over: 0.5 }),
		right: line(right, { w: 2.2, heavy: 0.6, centre: [165, 200], seed: seed + 1, over: 0.5 }),
		bottom: line([[1, 6], [110, 6.6], [230, 5.6], [329, 6.2]], { w: 2.2, heavy: 0.8, centre: [165, 0], seed: seed + 2, over: 1.5 }),
		bottomShade: hatch(box(8, 8, 330, 13), 0.9, 2.6, seed + 3, { cluster: 5, skip: 0.35, trim: 0.5 }),
	};
}

/** A kraft luggage tag on a string, 190 x 80: the string runs up to a pin at (44, 4). */
function tag(seed: number) {
	const body: P[] = [...roundRect(18, 34, 186, 76, 4, 3).slice(0, 8), [18, 76], [4, 55], [18, 34]];
	const shape = jitter(body, seed, 0.7);
	const eyelet = ellipse(20, 55, 4.2, 4.2, 14);
	const ring = ellipse(20, 55, 6.6, 6.6, 16);
	return {
		face: pathOf(shape, true),
		wash: wash(shape, seed + 1, 0.8, 1.6),
		hole: pathOf(eyelet, true),
		ink:
			outline(shape, { w: 1.4, heavy: 1, centre: [95, 55], seed: seed + 2 }) +
			outline(ring, { w: 0.8, seed: seed + 3 }) +
			outline(eyelet, { w: 0.7, seed: seed + 4 }) +
			line([[20, 50], [26, 32], [36, 14], [44, 5]], { w: 0.9, seed: seed + 5, over: 0.3 }) +
			line([[21, 50], [32, 30], [40, 16], [45, 6]], { w: 0.6, seed: seed + 6, over: 0.3 }),
		pin: outline(ellipse(45, 4, 3.6, 3.2, 12), { w: 1.2, heavy: 0.8, centre: [45, 4], seed: seed + 7 }),
		pinFace: pathOf(ellipse(45, 4, 3.6, 3.2, 12), true),
		shade: hatch([[30, 70], [186, 70], [186, 76], [18, 76]], 0.95, 2.2, seed + 8, { cluster: 4, skip: 0.3, trim: 0.5 }),
	};
}

/** A strip of masking tape with torn ends, 200 x 34. */
function tape(seed: number) {
	const torn = (x: number, dir: number): P[] => Array.from({ length: 8 }, (_, i): P => [x + (i % 2 === 0 ? 0 : dir * (2 + ((i * 7 + seed) % 3))), 3 + (i * 28) / 7]);
	const rightEdge = torn(194, 1);
	const leftEdge = torn(6, -1).reverse();
	const shape: P[] = [...rightEdge, [100, 31.6], ...leftEdge, [100, 2.4]];
	return {
		face: pathOf(shape, true),
		ink:
			line(rightEdge, { w: 0.7, seed: seed + 1, over: 0 }) +
			line(leftEdge, { w: 0.7, seed: seed + 2, over: 0 }) +
			line([[8, 3], [100, 2.4], [192, 3]], { w: 0.5, seed: seed + 3, over: 0 }) +
			line([[8, 31], [100, 31.6], [192, 31]], { w: 0.8, heavy: 0.5, centre: [100, 0], seed: seed + 4, over: 0 }),
		crinkle: hatch(box(14, 5, 34, 29), 1.25, 3.4, seed + 5, { cluster: 3, skip: 0.5, trim: 0.6 }) + hatch(box(168, 5, 188, 29), 1.3, 3.4, seed + 6, { cluster: 3, skip: 0.5, trim: 0.6 }),
	};
}

/** A sign plate on two brackets, 250 x 70: the brackets from y 0 to 12, the plate below. */
function plate(seed: number) {
	const outer = jitter(roundRect(3, 12, 247, 66, 9, 5), seed, 0.6);
	const inner = jitter(roundRect(10, 18, 240, 60, 5, 4), seed + 1, 0.5);
	const screw = (x: number, i: number) =>
		outline(ellipse(x, 39, 3.6, 3.6, 12), { w: 0.9, seed: seed + 10 + i }) + line([[x - 2.4, 40.6], [x + 2.4, 37.4]], { w: 0.7, seed: seed + 20 + i, over: 0 });
	return {
		face: pathOf(outer, true),
		ink:
			outline(outer, { w: 2, heavy: 1.2, centre: [125, 39], seed: seed + 2 }) +
			outline(inner, { w: 0.9, seed: seed + 3 }) +
			screw(19, 0) +
			screw(231, 1) +
			line([[60, 0], [60, 13]], { w: 1.6, seed: seed + 4, over: 0 }) +
			line([[190, 0], [190, 13]], { w: 1.6, seed: seed + 5, over: 0 }) +
			outline(box(54, 0, 66, 3), { w: 0.8, seed: seed + 6 }) +
			outline(box(184, 0, 196, 3), { w: 0.8, seed: seed + 7 }),
		shade: hatch([[12, 62], [244, 60], [240, 66], [8, 66]], 0.95, 2, seed + 8, { cluster: 4, skip: 0.25, trim: 0.5 }),
	};
}

/** A pencil, point down and left, in a 24 x 24 box. */
function pencilMark(seed: number) {
	const at = (along: number, side: number): P => [2 + along * 0.7071 + side * 0.7071, 22 - along * 0.7071 + side * 0.7071];
	const body: P[] = [at(6, 2.6), at(21, 2.6), at(21, -2.6), at(6, -2.6)];
	const rubber: P[] = [at(23.4, 2.6), at(25.6, 2), at(26.2, 0), at(25.6, -2), at(23.4, -2.6)];
	return {
		face: pathOf(body, true),
		rubber: pathOf([...rubber, at(21, -2.6), at(21, 2.6)], true),
		ink:
			outline(body, { w: 0.9, heavy: 0.6, centre: at(13, 0), seed: seed }) +
			line([at(6, 2.6), at(0, 0), at(6, -2.6)], { w: 0.9, seed: seed + 1, over: 0.3 }) +
			line([at(7, 0), at(20.5, 0)], { w: 0.5, seed: seed + 2, over: 0 }) +
			line([at(23.4, 2.6), at(23.4, -2.6)], { w: 0.7, seed: seed + 3, over: 0 }) +
			line([at(21, 2.6), ...rubber, at(21, -2.6)], { w: 0.9, seed: seed + 4, over: 0 }),
		tip: pathOf([at(0, 0), at(2.4, 1), at(2.4, -1)], true),
	};
}

/** A writing line, 300 x 8, stretched under the address. */
function writingLine(seed: number) {
	return line([[1, 4.4], [80, 3.6], [170, 4.6], [299, 3.8]], { w: 1.6, heavy: 0.4, centre: [150, 0], seed, over: 1 });
}

export function art() {
	return {
		windowBar: windowBar(7101),
		windowFrame: windowFrame(7131),
		tag: tag(7201),
		tape: tape(7301),
		plate: plate(7501),
		pencil: pencilMark(7601),
		underline: writingLine(7651),
	};
}
