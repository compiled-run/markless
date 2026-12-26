import { computed } from '@markless/core';
import { pickedNote } from '../server/picked.ts';

export function PickedReader({ name }: { name: string }) @{
	const picked = computed(async () => pickedNote(name));

	@try {
		<p data-picked>{picked}</p>
	} @pending {
		<p>Loading</p>
	}
}
