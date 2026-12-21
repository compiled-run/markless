import { computed } from '@markless/core';
import { loadRow } from '../src/rows.ts';

export default function RowPage() @{
	const user = computed(async () => loadRow());

	<main>
		@try {
			<p data-name>{user.name}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
