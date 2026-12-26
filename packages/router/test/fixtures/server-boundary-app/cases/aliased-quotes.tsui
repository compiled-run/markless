import { computed, state } from '@markless/core';
import { loadQuoteTotal } from '@/lib/aliased-quotes.ts';

export default function AliasedQuotes() @{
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
