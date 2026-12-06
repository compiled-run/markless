import { shared, state } from '@markless/core';
import { describeTaps } from './describe.ts';

// The app's one store, defined in its own module and called by each page itself.
export const store = shared(() => {
	const box = state({ taps: 0, phase: 'idle' as 'idle' | 'tapped', summary: 'No taps yet' });
	return {
		...box,
		tap() {
			box.taps = box.taps + 1;
			box.phase = 'tapped';
			box.summary = describeTaps(box.taps);
		},
	};
});
