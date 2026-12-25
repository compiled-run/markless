import { computed } from '@markless/core';
import { slowRowCount } from '../server/slow-rows.ts';

export default function TwoSaves() @{
	const count = computed(async () => slowRowCount());

	<main>
		@try {
			<p data-count>{count}</p>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" data-save onClick={() => fetch('/api/slow-rows', { method: 'POST' })}>{'Add'}</button>
	</main>
}
