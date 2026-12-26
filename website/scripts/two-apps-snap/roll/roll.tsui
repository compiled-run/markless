import { shared, state } from '@markless/core';

export const roll = shared(() => {
	const photos = state({
		shots: new Array<{ id: number; frame: number; slot: number }>(),
		taken: 0,
		room: 4,
	});
	return photos;
});
