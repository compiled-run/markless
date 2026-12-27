import { computed, shared, state } from '@markless/core';

export const basket = shared(() => {
	let units = state(1);
	const doubled = computed(() => units * 2);
	return { units, doubled, add() { units++; } };
});
