import { computed, state } from '@markless/core';
import { loadRow, type Row } from '../src/rows.ts';

export default function DynamicKeyPage() @{
	const user = computed(async () => loadRow());
	let field = state<keyof Row>('name');

	<main>
		@try {
			<p data-shown>{user[field]}</p>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" data-show onClick={() => (field = 'email')}>Show email</button>
	</main>
}
