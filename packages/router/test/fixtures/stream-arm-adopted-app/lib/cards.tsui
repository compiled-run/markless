import { computed } from '@markless/core';
import { heldRead } from '../server/held.ts';

export function Card({ name }: { readonly name: string }) @{
	const own = computed(async () => heldRead(name));

	@try {
		<p data-card={name}>{own}</p>
	} @pending {
		<p data-card={name}>wait</p>
	}
}
