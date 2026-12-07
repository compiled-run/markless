import { shared, state } from '@markless/core';
import { ask, watch } from './feed.ts';

export const feed = shared(() => {
	const box = state({ phase: 'idle' as 'idle' | 'live', ticks: 0, answer: 'none', ok: false });
	return {
		...box,
		connect() {
			if (box.phase !== 'idle') return;
			box.phase = 'live';
			watch((view) => {
				box.ticks = view.ticks;
			});
		},
		async send(text: string) {
			const result = await ask(text);
			box.ok = result.ok;
			box.answer = result.answer;
		},
	};
});
