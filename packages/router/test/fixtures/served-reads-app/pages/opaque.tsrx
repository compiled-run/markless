import { computed, state } from '@markless/core';
import { describe, loadRow } from '../src/rows.ts';

export default function OpaquePage() @{
	const user = computed(async () => loadRow());
	let shown = state('');

	<main>
		@try {
			<p data-name>{user.name}</p>
		} @pending {
			<p>Loading</p>
		}
		<p data-shown>{shown}</p>
		<button type="button" data-show onClick={() => (shown = describe(user))}>Describe</button>
	</main>
}
