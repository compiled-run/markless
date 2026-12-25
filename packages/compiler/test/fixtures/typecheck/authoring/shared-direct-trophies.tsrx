import { shared, state } from '@markless/core';

export const trophies = shared(() => {
	const box = state({ won: [] as string[], title: 'Cabinet' });
	return {
		...box,
		award(name: string) {
			box.won.push(name);
		},
	};
});
