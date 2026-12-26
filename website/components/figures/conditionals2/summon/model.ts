// The summoning figure's values: whether the crystal sits in the socket, where a dragged crystal lands, and what the live region says.
import type { P } from '../pen.ts';

/** How near the socket, in drawing units, the crystal must be to power the circle. */
export const REACH = 34;

export const inSocket = (at: P, socket: P) => Math.hypot(at[0] - socket[0], at[1] - socket[1]) < REACH;

export function describeSummon(summoned: boolean, name: string): string {
	if (summoned) return 'You put the crystal in. A new familiar is summoned, and its name sign is blank.';
	const typed = name.trim();
	return typed
		? `You took the crystal out. The familiar and its sign are gone from the page, and the name ${typed} went with them.`
		: 'You took the crystal out. The familiar and its sign are gone from the page.';
}
