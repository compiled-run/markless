import { computed, state } from '@markless/core';
import { answer } from '../matched-values/gates.ts';

export function ObjectKey() @{
	let filters = state({ q: 'a' });
	const results = computed(async () => {
		const query = filters;
		return answer(`results:${query.q}`, `found ${query.q}`);
	});
	const config = computed(() => ({ id: 'x', format: (value: string) => value.toUpperCase() }));
	const id = computed(() => config.id);
	const label = computed(async () => answer(`label:${id}`, `label ${id}`));

	<section>
		<button type="button" data-b onClick={() => (filters.q = 'b')}>B</button>
		@try {
			<div><p data-results>{results}</p><p data-label>{label}</p></div>
		} @pending {
			<p>Loading</p>
		}
	</section>
}
