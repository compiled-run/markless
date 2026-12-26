// The level figure's values: the board's tilt in steps, the bubble worked out from it, and what the live region says.
export const STEPS = 6;
export const START = 4;
/** Degrees of tilt per step, pixels the bubble moves per step, and pixels of drag per step. */
export const DEGREES_PER_STEP = 1.5;
export const SHIFT_PER_STEP = 7;
export const DRAG_PER_STEP = 10;
/** How far a held bubble can be pushed, in drawing units, before the vial stops it. */
export const REACH = 46;

export const clampTilt = (n: number) => Math.max(0, Math.min(STEPS, n));
export const degrees = (tilt: number) => tilt * DEGREES_PER_STEP;
/** The computed value: where the bubble sits, worked out from the tilt alone. */
export const bubbleAt = (tilt: number) => tilt * SHIFT_PER_STEP;
export const lifted = (from: number, startY: number, nowY: number) => clampTilt(from + Math.round((startY - nowY) / DRAG_PER_STEP));
/** A held bubble follows the finger, a little behind it, until the vial's end stops it. */
export const pulled = (dx: number) => dx * 0.9;
export const shownAt = (bubble: number, pull: number) => Math.max(-REACH, Math.min(REACH, bubble + pull));

export function describeTilt(tilt: number): string {
	if (tilt === 0) return 'The board is flat, so the bubble sits between the lines.';
	return `The board tilts ${degrees(tilt)}°, so the bubble sits toward the high end.`;
}

export const SLIPPED = 'You let go and the bubble slid back to where the tilt puts it.';
