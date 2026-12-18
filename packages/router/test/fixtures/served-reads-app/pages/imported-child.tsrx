import { computed } from '@markless/core';
import { Badge } from '../src/badge.tsrx';
import { loadRow } from '../src/rows.ts';

export default function ImportedChildPage() @{
	const user = computed(async () => loadRow());

	<main>
		@try {
			<Badge user={user} />
		} @pending {
			<p>Loading</p>
		}
	</main>
}
