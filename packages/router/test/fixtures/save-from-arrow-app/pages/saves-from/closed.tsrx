import { computed, state } from '@markless/core';
import { addVisit, loadVisits } from '../../src/saves-from/visits.ts';

export default function Closed() @{
	let open = state(false);
	const visits = computed(async () => await loadVisits('closed'));

	<main>
		<button type="button" data-open onClick={() => (open = !open)}>Open</button>
		<button type="button" data-press="arrow" onClick={() => addVisit()}>Arrow</button>
		@if (open) {
			@try {
				<p data-visits>{visits}</p>
			} @pending {
				<p>Loading</p>
			}
		}
	</main>
}
