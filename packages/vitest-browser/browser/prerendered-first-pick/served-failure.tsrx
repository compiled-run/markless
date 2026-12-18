import { computed, state } from '@markless/core';
import { answer } from '../matched-values/gates.ts';

// The server's answer fails; the browser's succeeds.
export function ServedFailure() @{
	let region = state('north');
	let note = state('');
	const label = computed(() => region.toUpperCase());
	const forecast = computed(async () => {
		const at = label;
		if (typeof document === 'undefined') throw new Error('offline');
		return answer(`forecast:${at}`, `sun in ${at}`);
	});

	<section>
		<button type="button" data-note onClick={() => (note = 'noted')}>Note</button>
		<button type="button" data-south onClick={() => (region = 'south')}>South</button>
		<b data-noted>{note}</b>
		@try {
			<p data-forecast>{forecast}</p>
		} @catch (error, reset) {
			<p>
				<span data-failed>{error.message}</span>
				<button type="button" data-retry onClick={reset}>Retry</button>
			</p>
		}
	</section>
}
