import { computed, state } from '@markless/core';
import { loadRow } from '../src/rows.ts';

export default function SpreadPage() @{
	const user = computed(async () => loadRow());
	let shown = state('');

	<main>
		@try {
			<p data-name>{user.name}</p>
		} @pending {
			<p>Loading</p>
		}
		<p data-shown>{shown}</p>
		<button type="button" data-show onClick={() => (shown = Object.values({ ...user }).join(' '))}>
			Show all
		</button>
	</main>
}
