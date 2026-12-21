import { computed } from '@markless/core';
import { quoteTotal } from '../server/vendors.ts';

export default function QuoteBeforeShown() @{
	const total = computed(async () => quoteTotal(2));

	<main>
		@try {
			<p data-total>{total}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
