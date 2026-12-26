// The lamp figure's values: where the lamp stands, where the shadow falls from it, and what the live region says.
/** The lamp's stops along the table, in table units left and right of the mug. */
export const STOPS = [-215, -150, -94, 94, 150, 215] as const;
export const START = 1;
/** Drawing units of drag per stop. */
export const DRAG_PER_STOP = 44;
/** The lamp's bulb sits this far behind the mug and this high above the table. */
export const BULB = { y: 46, z: 220 } as const;
export const MUG = { r: 34, h: 80 } as const;

export const clampStop = (n: number) => Math.max(0, Math.min(STOPS.length - 1, n));
export const moved = (from: number, startX: number, nowX: number) => clampStop(from + Math.round((nowX - startX) / DRAG_PER_STOP));

/** The computed value: which way and how far the shadow falls, from the lamp's place alone. */
export function shadowOf(stop: number): { side: 'left' | 'right'; length: number } {
	const x = STOPS[clampStop(stop)] ?? 0;
	const reach = Math.round((Math.hypot(x, BULB.y) * MUG.h) / (BULB.z - MUG.h));
	return { side: x < 0 ? 'right' : 'left', length: reach };
}

export function describeLamp(stop: number): string {
	const { side } = shadowOf(stop);
	const near = Math.abs(STOPS[clampStop(stop)] ?? 0) < 100;
	return `The lamp is ${side === 'right' ? 'left' : 'right'} of the mug, so the shadow falls ${near ? 'a little' : 'a long way'} to the ${side}.`;
}

export const NOTHING_TO_HOLD = 'A shadow has nothing to hold. It moves when the lamp moves.';
