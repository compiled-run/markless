import { shared, state } from '@markless/core';

export const cart = shared(() => {
	const c = state({ count: 0 });
	return {
		...c,
		add() {
			c.count = c.count + 1;
		},
	};
});
