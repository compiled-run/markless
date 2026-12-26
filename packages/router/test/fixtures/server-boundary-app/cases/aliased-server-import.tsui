import { computed, state } from '@markless/core';
import { quoteTotal } from '@/server/by-tsconfig-path.ts';

export default function Jobs() @{
	let jobs = state(1);
	const total = computed(async () => quoteTotal(jobs));

	<main>
		@try {
			<p data-total>{total}</p>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" onClick={() => jobs++}>More jobs</button>
	</main>
}
