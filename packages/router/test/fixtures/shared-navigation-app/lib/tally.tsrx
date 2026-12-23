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

export function TallyButtons() @{
	const t = tally();
	<div>
		<button type="button" data-add onClick={() => t.add()}>add</button>
		<button type="button" data-set-late onClick={() => void setTimeout(() => t.set(5), 400)}>set later</button>
		<button type="button" data-add-late onClick={() => void setTimeout(() => t.add(), 400)}>add later</button>
	</div>
}
