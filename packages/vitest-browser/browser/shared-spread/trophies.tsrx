import { shared, state } from '@markless/core';

export const trophies = shared(() => {
	const value = state({ won: new Set<string>(['Cool dog']), list: ['Gold'] as string[] });
	return {
		...value,
		award(name: string) {
			value.won.add(name);
			value.list.push(name);
		},
	};
});
