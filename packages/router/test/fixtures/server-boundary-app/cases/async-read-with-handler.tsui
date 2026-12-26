import { computed, state } from '@markless/core';

export default function AsyncReadWithHandler() @{
	const total = computed(async () => 'answered in the browser');
	let presses = state(0);

	<main>
		@try {
			<p data-total>{total}</p>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" data-count onClick={() => presses++}>{presses}</button>
	</main>
}
