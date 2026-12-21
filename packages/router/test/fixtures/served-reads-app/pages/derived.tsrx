import { computed } from '@markless/core';
import { loadRow } from '../src/rows.ts';

export default function DerivedPage() @{
	const user = computed(async () => loadRow());
	const shout = computed(() => user.name.toUpperCase());

	<main>
		@try {
			<p data-name>{shout}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
