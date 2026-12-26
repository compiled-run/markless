// The dialogue figure's values: the three things you can say, the one reply each gets, and where the stick is pointing.
export const ANSWERS = ['coin', 'sword', 'flower'] as const;
export type Answer = (typeof ANSWERS)[number];
export type Said = Answer | 'nothing';

export const REPLIES: Record<Said, string> = { coin: 'Pass.', sword: 'Rude!', flower: 'Aww.', nothing: 'Well?' };

/** The stick must be pushed this far from the middle, in drawing units, before it points at a wedge. */
export const DEAD = 10;

/** The wedge a pushed stick points at, or nothing while it sits near the middle. */
export function aimAt(dx: number, dy: number): Answer | '' {
	if (Math.hypot(dx, dy) < DEAD) return '';
	const a = Math.atan2(dy, dx);
	if (a < -Math.PI / 6 && a > (-Math.PI * 5) / 6) return 'coin';
	return dx < 0 ? 'sword' : 'flower';
}

/** Keeps a pushed stick inside its well. */
export function clampStick(dx: number, dy: number, reach: number): [number, number] {
	const l = Math.hypot(dx, dy);
	return l <= reach ? [dx, dy] : [(dx / l) * reach, (dy / l) * reach];
}

const OFFERED: Record<Said, string> = { coin: 'You offer a coin', sword: 'You draw your sword', flower: 'You hold out a flower', nothing: 'You say nothing' };

export function describeAnswer(said: Said): string {
	return `${OFFERED[said]}. The skull says ${REPLIES[said]} That is the only reply on the page.`;
}
