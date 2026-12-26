import { shared, state } from '@markless/core';

export const tally = shared(() => {
	const t = state({ count: 0 });
	return {
		...t,
		set(count: number) {
			t.count = count;
		},
		add() {
			t.count = t.count + 1;
		},
	};
});

// The answer decides when the write lands; the mark tells that it did.
async function afterAnswer(write: () => void) {
	await fetch('/late-answer');
	write();
	document.documentElement.dataset.landed = 'yes';
}

export function TallyButtons() @{
	const t = tally();
	<div>
		<button type="button" data-add onClick={() => t.add()}>add</button>
		<button type="button" data-set-late onClick={() => void afterAnswer(() => t.set(5))}>set later</button>
		<button type="button" data-add-late onClick={() => void afterAnswer(() => t.add())}>add later</button>
	</div>
}
