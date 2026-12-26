import { computed } from '@markless/core';
import { askedTimes } from '../server/asks.ts';

export function QuoteReader() @{
	const total = computed(async () => askedTimes());

	@try {
		<p data-total>{total}</p>
	} @pending {
		<p>Loading</p>
	}
}
