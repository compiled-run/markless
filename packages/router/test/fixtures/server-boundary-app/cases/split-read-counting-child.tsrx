import { computed } from '@markless/core';
import { askedTimes } from '../server/asks.ts';
import { CountingButton } from '../components/counting-button.tsrx';

export default function ReadWithCountingChild() @{
	const total = computed(async () => askedTimes());

	<main>
		@try {
			<p data-total>{total}</p>
		} @pending {
			<p>Loading</p>
		}
		<CountingButton />
	</main>
}
