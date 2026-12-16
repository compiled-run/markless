import { computed, state } from '@markless/core';
import { rateFor } from '../Server/rates.ts';

export default function JobsByAnotherSpelling() @{
	let jobs = state(1);
	const rate = computed(async () => rateFor(jobs));

	<main>
		@try {
			<p data-rate>{rate}</p>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" onClick={() => jobs++}>More jobs</button>
	</main>
}
