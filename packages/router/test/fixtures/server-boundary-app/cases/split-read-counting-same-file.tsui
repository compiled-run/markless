import { computed, state } from '@markless/core';
import { quoteTotal } from '../server/vendors.ts';

export default function ReadWithCounterInFile() @{
	const total = computed(async () => quoteTotal(2));
	let presses = state(0);

	<main>
		@try {
			<p data-total>{total}</p>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" data-count onClick={() => presses++}>{'Count'}</button>
		<span data-presses>{presses}</span>
	</main>
}
