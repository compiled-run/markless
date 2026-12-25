import { computed, state } from '@markless/core';

/** What it shows is worked out from state it starts with. */
export function Words({ first }: { first: string }) @{
	let rows = state([first, 'wombat']);
	const shown = computed(() => rows.map((word) => word.toUpperCase()));
	<section>
		<p data-words="">{shown.join()}</p>
		<button type="button" data-add="" onClick={() => (rows = [...rows, 'panda'])}>Add</button>
	</section>
}
