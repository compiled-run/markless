import { computed, state } from '@markless/core';
import { loadRow } from '../src/rows.ts';

export default function HandlerLaterPage() @{
	const user = computed(async () => loadRow());
	let shown = state('');

	<main>
		@try {
			<p data-name>{user.name}</p>
		} @pending {
			<p>Loading</p>
		}
		<p data-shown>{shown}</p>
		<button type="button" data-show onClick={() => (shown = user.email)}>Show email</button>
	</main>
}
