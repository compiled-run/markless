import { computed } from '@markless/core';
import { askedTimes } from '../server/asks.ts';
import { SavingButton } from '../components/saving-button.tsrx';

export default function ReadWithSavingChild() @{
	const total = computed(async () => askedTimes());

	<main>
		@try {
			<p data-total>{total}</p>
		} @pending {
			<p>Loading</p>
		}
		<SavingButton />
	</main>
}
