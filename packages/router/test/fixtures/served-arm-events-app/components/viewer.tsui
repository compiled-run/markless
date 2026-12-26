import { shared, state } from '@markless/core';

export const viewer = shared(
	() => {
		let signedIn = state(true);
		return { signedIn };
	},
	{ scope: 'app' },
);
