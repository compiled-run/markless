import { shared, state } from '@markless/core';

export type Press = 'left' | 'right' | 'jump';

export const pad = shared(() => {
	const buttons = state({ presses: new Array<Press>() });
	return buttons;
});
