import { shared, state } from '@markless/core';

export const log = shared(() => {
	const kept = state({ said: '' });
	return { ...kept, say(said: string) { kept.said = said; } };
}, { scope: 'app' });
