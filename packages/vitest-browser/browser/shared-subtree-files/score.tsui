import { computed, shared, state } from '@markless/core';

export const score = shared(
	() => {
		const value = state({ points: 1 });
		const doubled = computed(() => value.points * 2);
		return { ...value, doubled };
	},
	{ scope: 'subtree' },
);
