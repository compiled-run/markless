import { computed, shared, state } from '@markless/core';

type Note = { readonly id: string; readonly text: string; readonly tags: readonly string[] };

export const desk = shared(() => {
	let notes = state<readonly Note[]>([]);
	const note = computed(() => notes[0] ?? null);
	return {
		notes,
		note,
		open() {
			notes = [{ id: 'n1', text: 'first', tags: ['a', 'b'] }];
		},
		edit() {
			notes = [{ id: 'n1', text: 'second', tags: ['b', 'c'] }];
		},
	};
});
