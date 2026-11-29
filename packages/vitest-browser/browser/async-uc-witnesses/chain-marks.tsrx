import { computed, state } from '@markless/core';
import { answer } from '../matched-values/gates.ts';

export function ChainMarks() @{
	let region = state('north');
	let round = state(0);
	const depot = computed(async () => {
		const at = region;
		return answer(`depot:${at}`, { id: `${at}-depot`, round });
	});
	const route = computed(async () => {
		const from = depot.id;
		return answer(`route:${from}`, { id: `${from}-route` });
	});
	const depotName = computed(() => depot.id.toUpperCase());
	const eta = computed(async () => {
		const along = route.id;
		return answer(`eta:${along}`, { id: `${along}-eta` });
	});

	<section>
		<button type="button" data-south onClick={() => (region = 'south')}>South</button>
		<button type="button" data-again onClick={() => (round = round + 1)}>Again</button>
		<button
			type="button"
			data-poll
			onClick={() => {
				const id = setInterval(() => {
					clearInterval(id);
					region = 'south';
				}, 0);
			}}
		>
			Poll
		</button>
		@try {
			<div data-board>
				<p data-depot>{depot.id}</p>
				<p data-route>{route.id}</p>
				<p data-eta>{eta.id}</p>
				<p data-depot-name>{depotName}</p>
			</div>
		} @pending {
			<p data-pending>Loading</p>
		} @catch (error, reset) {
			<p>
				<span data-failed>{error.message}</span>
				<button type="button" data-retry onClick={reset}>Retry</button>
			</p>
		}
	</section>
}
