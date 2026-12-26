import { computed } from '@markless/core';
import { savedNote } from '../server/notes.ts';

export function NoteReader({ name }: { name: string }) @{
	const note = computed(async () => savedNote(name));

	@try {
		<p data-note>{note}</p>
	} @pending {
		<p>Loading</p>
	}
}
