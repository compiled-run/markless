import { computed, state } from '@markless/core';
import { loadQuoteTotal } from '../lib/quotes.ts';

export default function Quotes() @{
	let jobs = state(1);
	const total = computed(async () => loadQuoteTotal(jobs));

	<main>
		@try {
			<p data-total>{total}</p>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" onClick={() => jobs++}>More jobs</button>
	</main>
}
