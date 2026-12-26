import { element, shared, state } from '@markless/core';

export const returnStore = shared(
	() => {
		const links = element<HTMLAnchorElement[]>();
		const box = state({ returning: '' });
		return { links, box };
	},
	{ scope: 'app' },
);
