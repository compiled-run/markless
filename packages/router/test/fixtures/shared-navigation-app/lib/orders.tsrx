import { shared, state } from '@markless/core';
import { NO_ORDERS } from './no-orders.ts';

export const orders = shared(() => {
	let box = state({ status: 'idle', count: 0, list: NO_ORDERS });
	return {
		box,
		load() {
			box.status = 'live';
			box.list = [{ id: 'a', text: 'first' }];
		},
		async add() {
			box.list = [...box.list, { id: 'b', text: 'second' }];
			for (let step = 0; step < 50; step++) {
				await Promise.resolve();
				box.count++;
			}
		},
	};
});
