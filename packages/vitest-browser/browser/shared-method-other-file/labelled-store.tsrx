import { computed, shared, state } from '@markless/core';
import { countLabel } from './count-label.ts';

export const labelled = shared(() => {
	const box = state({ count: 0 });
	const label = computed(() => countLabel(box.count));
	return {
		...box,
		label,
		async addTwice() {
			if (!label?.text) return;
			box.count += 1;
			await Promise.resolve();
			box.count += 1;
		},
	};
}, { scope: 'app' });
