import { computed, shared } from '@markless/core';
import { savedRows } from '../server/branches.ts';

export const savedTotal = shared(() => {
	const total = computed(async () => savedRows('total'));
	return { total };
});
