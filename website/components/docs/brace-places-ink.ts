// The three sketches of the reading page's sentence about braces: words on a page, a balloon grown by an attribute, a press that runs a function.
import { line, outline, wash } from '../figures/ink/ink.ts';
import { box, events, pointer, ring, type Sketch, tilt } from './term-ink.ts';

/** A swipe of highlighter under the braces of a written code line, and a loose arrow down to what they make. */
function bracesMake(x0: number, x1: number, seed: number) {
	return {
		swipe: wash([[x0, 9], [x1, 7], [x1 + 1, 26], [x0 + 1, 28]], seed, 1.2, 2),
		arrow: line([[100, 36], [102, 46], [100, 56]], { w: 1.1, seed: seed + 1, over: 0.3 }) + line([[95, 50], [100, 57], [105, 50]], { w: 1.1, seed: seed + 2, over: 0.2 }),
	};
}

/** Braces between two tags, and the words they put on the page. */
function inText(): Sketch {
	const made = bracesMake(46, 88, 1201);
	const page = box(44, 66, 156, 118, 5);
	return {
		paper: wash(page, 1204, 0.4, 0.6), cover: '', pink: made.swipe, hatch: '',
		ink: outline(page, { w: 1.5, heavy: 0.7, seed: 1205 }),
		fine: made.arrow,
		labels: [tilt('code', 24, 22, '<p>{cool}% cool</p>', -1), tilt('page', 72, 97, '40% cool', -3)],
	};
}

/** Braces after an attribute's name, and the balloon they grow. */
function inAttribute(): Sketch {
	const made = bracesMake(58, 168, 1221);
	const small = ring(62, 92, 9).slice(0, -1);
	const big = ring(142, 88, 24).slice(0, -1);
	return {
		paper: '', cover: '', pink: made.swipe + wash(small, 1224, 0.4, 0.6) + wash(big, 1225, 0.6, 0.8), hatch: '',
		ink:
			outline(small, { w: 1.3, heavy: 0.5, seed: 1226 }) + outline(big, { w: 1.5, heavy: 0.8, seed: 1227 }) +
			line([[62, 101], [60, 109], [63, 118]], { w: 0.9, seed: 1228, over: 0.2 }) + line([[142, 112], [140, 117], [143, 124]], { w: 0.9, seed: 1229, over: 0.2 }) + pointer([80, 91], [108, 90], 1230),
		fine: made.arrow,
		labels: [tilt('code', 18, 22, "style={'--cool:' + cool}", -1)],
	};
}

/** Braces after onClick, and the finger press that runs the function named in them. */
function asHandler(): Sketch {
	const press = events();
	return {
		...press,
		pink: press.pink + wash([[103, 9], [147, 7], [148, 26], [104, 28]], 1242, 1.2, 2),
		fine: '',
		labels: [tilt('code', 50, 22, 'onClick={push}', -1)],
		ink: press.ink + line([[100, 28], [101, 34], [100, 41]], { w: 1.1, seed: 1243, over: 0.3 }) + line([[95, 36], [100, 42], [105, 36]], { w: 1.1, seed: 1244, over: 0.2 }),
	};
}

export const drawing = () => ({ inText: inText(), inAttribute: inAttribute(), asHandler: asHandler() });
