import { computed } from '@markless/core';
import { loadVisits } from './visits.ts';

export function Total({ room }: { readonly room: string }) @{
	const visits = computed(async () => await loadVisits(room));

	@try {
		<p data-visits>{visits}</p>
	} @pending {
		<p>Loading</p>
	}
}
