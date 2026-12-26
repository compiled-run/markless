// The room figure's live-region sentences: what leaving takes off the page, and what coming back builds.
export function describeRoom(inside: boolean, smashed: number): string {
	if (inside) return 'You went in. The room was built new, and both pots are whole.';
	if (smashed === 0) return 'You left. The room is gone from the page.';
	return `You left. The room is gone from the page, with the ${smashed === 1 ? 'pot' : 'pots'} you smashed.`;
}

export const SMASHED = 'Smash. The pot lies in pieces.';
