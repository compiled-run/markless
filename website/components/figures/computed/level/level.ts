// A board lifted at one end and a spirit level standing on it: the board's tilt is the state, the bubble is worked out from it.
import { ellipse, jitter, roundRect } from '../../ink/desk.ts';
import { hatch, line, outline, pathOf, r1, resample, stroke, wash } from '../../ink/ink.ts';
import type { P } from '../../ink/ink.ts';
import { degrees, STEPS } from './model.ts';

export const WIDTH = 560;
export const HEIGHT = 196;
/** Where the board's lower left corner rests on the ground; it turns about this point. */
export const PIVOT: P = [40, 160];
const LENGTH = 474;
const THICK = 22;
/** The vial's centre in the board's own frame, where the bubble sits when the board is level. */
export const VIAL: P = [242, -44];

function boardArt() {
	const shape = jitter(resample(roundRect(0, -THICK, LENGTH, 0, 3), 6, true), 7101, 0.8);
	const under: P[] = [[0, -7], [LENGTH, -7], [LENGTH, 0], [0, 0]];
	const grain = [
		[[14, -15], [120, -13.5], [210, -16], [330, -14], [450, -15]],
		[[40, -9], [160, -10.5], [250, -8.5], [360, -10], [400, -9.5]],
	].map((run, i) => line(resample(run as P[], 8), { w: 0.55, seed: 7110 + i, over: 0.5, wobble: 0.5 })).join('');
	const knot = outline(ellipse(60, -12, 9, 3.4, 18), { w: 0.6, seed: 7120 }) + outline(ellipse(60, -12, 4, 1.5, 12), { w: 0.5, seed: 7121 });
	const grip = roundRect(LENGTH - 66, -THICK - 1, LENGTH + 1, 1, 3);
	const ridges = [0, 1, 2, 3].map((i) => stroke([[LENGTH - 50 + i * 11, -THICK + 4], [LENGTH - 52 + i * 11, -4]], { w: 0.9, seed: 7130 + i, over: 0.3 })).join('');
	return {
		paper: pathOf(shape, true),
		shade: hatch(under, 0.15, 2.2, 7102, { cluster: 4, skip: 0.2, trim: 0.4 }),
		ink: outline(shape, { w: 1.9, heavy: 1.5, seed: 7103 }) + grain + knot,
		grip: wash(grip, 7104, 1.5, 2.5),
		ridges,
	};
}

function levelArt() {
	const [cx, cy] = VIAL;
	const body = jitter(resample(roundRect(cx - 150, -THICK - 42, cx + 150, -THICK, 5), 6, true), 7201, 0.7);
	const capL = roundRect(cx - 150, -THICK - 42, cx - 133, -THICK, 4);
	const capR = roundRect(cx + 133, -THICK - 42, cx + 150, -THICK, 4);
	const window = jitter(resample(roundRect(cx - 68, cy - 15, cx + 68, cy + 15, 15), 4, true), 7202, 0.5);
	const vial = roundRect(cx - 64, cy - 11, cx + 64, cy + 11, 11);
	const under: P[] = [[cx - 133, -THICK - 9], [cx + 133, -THICK - 9], [cx + 133, -THICK], [cx - 133, -THICK]];
	const marks = [-17, 17].map((dx, i) => stroke([[cx + dx, cy - 12], [cx + dx + 0.4, cy + 12]], { w: 1.5, seed: 7210 + i, over: 0.2 })).join('');
	const screws = [cx - 104, cx + 104].map((x, i) => outline(ellipse(x, cy, 4.5, 4.5, 14), { w: 0.8, seed: 7220 + i }) + stroke([[x - 3, cy + 1], [x + 3, cy - 1]], { w: 0.7, seed: 7225 + i, over: 0.2 })).join('');
	return {
		paper: pathOf(body, true),
		caps: pathOf(capL, true) + pathOf(capR, true),
		capHatch: hatch(capL, 0.9, 1.6, 7203, { cluster: 3 }) + hatch(capR, 0.9, 1.6, 7204, { cluster: 3 }),
		shade: hatch(under, -0.1, 2, 7205, { cluster: 4, skip: 0.15, trim: 0.3 }),
		window: pathOf(window, true),
		vial: pathOf(vial, true),
		ink: outline(body, { w: 1.6, heavy: 1.3, seed: 7206 }) + outline(window, { w: 1.2, heavy: 0.8, seed: 7207 }) + outline(capL, { w: 0.8, seed: 7208 }) + outline(capR, { w: 0.8, seed: 7209 }) + screws,
		marks,
	};
}

function bubbleArt() {
	const [cx, cy] = VIAL;
	const shape = ellipse(cx, cy, 15, 7.5, 30);
	const glint = [[cx - 8, cy - 3], [cx - 3, cy - 5], [cx + 3, cy - 5]] as P[];
	return {
		paper: pathOf(shape, true),
		wash: wash(shape, 7301, 1.2, 1.5),
		ink: outline(shape, { w: 1.1, heavy: 0.9, seed: 7302 }) + stroke(glint, { w: 0.8, seed: 7303, over: 0.3 }),
	};
}

const turn = (p: P, deg: number): P => {
	const a = (-deg * Math.PI) / 180;
	return [r1(PIVOT[0] + p[0] * Math.cos(a) - p[1] * Math.sin(a)), r1(PIVOT[1] + p[0] * Math.sin(a) + p[1] * Math.cos(a))];
};

/** For each tilt step: the hatched gap between the board and the ground. */
function tiltArt() {
	return Array.from({ length: STEPS + 1 }, (_, step) => {
		const deg = degrees(step);
		const end = turn([LENGTH, 0], deg);
		const gap: P[] = [[PIVOT[0] + 30, PIVOT[1]], turn([30, 0], deg), end, [end[0], PIVOT[1]]];
		return {
			gap: step === 0 ? '' : hatch(gap, 1.05, 2.1, 7400 + step, { cluster: 4, skip: 0.18, trim: 0.25 }),
			gapCross: step < 2 ? '' : hatch(gap.slice(0, 3).concat([[end[0] - 120, PIVOT[1]]]), -0.5, 3.2, 7420 + step, { cluster: 3, skip: 0.4 }),
		};
	});
}

function groundArt() {
	const y = PIVOT[1] + 1;
	const strip: P[] = [[24, y + 1], [WIDTH - 24, y + 1], [WIDTH - 40, y + 12], [40, y + 12]];
	return {
		ink: line(resample([[18, y], [WIDTH / 2, y + 0.6], [WIDTH - 18, y - 0.4]], 10), { w: 1.4, heavy: 0.6, seed: 7501, over: 1 }),
		hatch: hatch(strip, 2.4, 3.4, 7502, { cluster: 5, skip: 0.4, trim: 0.55 }),
	};
}

/** The rest-state hint in pencil: a short up-and-down arrow over the board's pink end. */
function hintArt() {
	const x = LENGTH - 33;
	const pts: P[] = [[x, -THICK - 52], [x + 1, -THICK - 14]];
	const head = (tip: P, dir: number) => stroke([[tip[0] - 6, tip[1] - dir * 7], tip, [tip[0] + 6, tip[1] - dir * 7]], { w: 1.1, seed: 7601 + dir, over: 0.4 });
	return line(pts, { w: 1.1, seed: 7600, over: 0.5 }) + head(pts[0]!, -1) + head(pts[1]!, 1);
}

/** The whole figure, frozen into level.art.ts. */
export function drawing() {
	return { width: WIDTH, height: HEIGHT, pivot: PIVOT, label: { x: PIVOT[0] + LENGTH - 96, y: PIVOT[1] + 32 }, board: boardArt(), level: levelArt(), bubble: bubbleArt(), gaps: tiltArt(), ground: groundArt(), hint: hintArt() };
}
