// The goalkeeper: every shot carries one mistake from the State page's list, the keeper (the build) saves it wherever it is aimed, and the ball comes back with the fix.
export type Beat = 'rest' | 'odd' | 'even';
export type Side = 'left' | 'centre' | 'right';

/** Where a shot can go: the goal mouth, kept a ball's width inside the posts, the bar and the grass. A shot aimed wide or over is clamped to the frame. */
export const MOUTH = { x0: 118, x1: 442, y0: 80, y1: 220 } as const;
/** The standing keeper's column: shots here are caught with both hands; outside it he dives. */
export const CENTRE_HALF = 46;

/** Each mistake: where it goes wrong, the line as written, then its fix. keeper.test.ts builds every one. Only what no other spelling gets past the build. Plainest first. */
export const MISTAKES = [
	{ where: 'Changed by a press', before: 'let cart = 0', after: 'let cart = state(0)' },
	{ where: 'A change inside a Map', before: 'votes.get(id).n++', after: 'votes.set(id, { n })' },
	{ where: 'state() made inside a press', before: 'let next = state(1)', after: 'let next = 1' },
] as const;

/** One mistake and its fix, said aloud. */
export const fixOf = ({ where, before, after }: (typeof MISTAKES)[number]) => `${where}: ${before} becomes ${after}.`;

/** A press without aiming shoots at these in turn, so each plain press looks different. */
export const PRESS_POINTS: readonly (readonly [number, number])[] = [
	[150, 205],
	[404, 104],
	[284, 178],
	[146, 112],
	[420, 214],
	[300, 96],
	[214, 150],
	[352, 196],
];

export interface View {
	/** Shots taken; the last one carried mistake (shots - 1) % 3. */
	readonly shots: number;
	readonly x: number;
	readonly y: number;
	readonly beat: Beat;
}

export const START: View = { shots: 0, x: 280, y: 170, beat: 'rest' };

const flip = (beat: Beat): Beat => (beat === 'odd' ? 'even' : 'odd');
const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Keep a point inside the frame, rounded to a whole unit. */
export const clampAim = (x: number, y: number): [number, number] => [Math.round(clampTo(x, MOUTH.x0, MOUTH.x1)), Math.round(clampTo(y, MOUTH.y0, MOUTH.y1))];

/** The mistake the ball carries now: the next one before any shot, else the one just shot. */
export const current = (view: View) => (view.shots === 0 ? 0 : (view.shots - 1) % MISTAKES.length);

/** Take a shot at a point: it always restarts at once, and the keeper always saves it. */
export function shoot(view: View, x: number, y: number): View {
	const [cx, cy] = clampAim(x, y);
	return { shots: view.shots + 1, x: cx, y: cy, beat: flip(view.beat) };
}

/** Where a plain press aims: the next point in turn. */
export const nextPoint = (view: View) => PRESS_POINTS[view.shots % PRESS_POINTS.length]!;

/** Arrow keys move the aim a small step, or a big one with Shift. */
export function steer(x: number, y: number, key: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown', big: boolean): [number, number] {
	const d = big ? 40 : 12;
	return clampAim(x + (key === 'ArrowLeft' ? -d : key === 'ArrowRight' ? d : 0), y + (key === 'ArrowUp' ? -d : key === 'ArrowDown' ? d : 0));
}

export const sideOf = (x: number): Side => (Math.abs(x - 280) <= CENTRE_HALF ? 'centre' : x < 280 ? 'left' : 'right');

/** The pose that meets a point: of the poses on that side, the one whose ball point is the lowest at or below it, so the keeper only ever lifts off the ground to reach. */
export function poseFor(x: number, y: number, poses: readonly { readonly name: string; readonly side: string; readonly ay: number }[]): string {
	const side = sideOf(x);
	const mine = poses.filter((p) => p.side === side).sort((a, b) => a.ay - b.ay);
	return (mine.find((p) => p.ay >= y) ?? mine.at(-1)!).name;
}

export function where(x: number, y: number): string {
	const side = sideOf(x);
	const top = y < 112;
	const low = y > 186;
	if (top && side !== 'centre') return `into the top ${side} corner`;
	if (top) return 'just under the bar';
	if (low && side !== 'centre') return `low to the ${side}`;
	if (low) return 'low down the middle';
	if (side !== 'centre') return `to the ${side}`;
	return 'straight at him';
}

export function describe(view: View): string {
	if (view.shots === 0) return 'Reset. The ball carries let cart = 0 again.';
	return `Saved, ${where(view.x, view.y)}. ${fixOf(MISTAKES[current(view)]!)}`;
}
