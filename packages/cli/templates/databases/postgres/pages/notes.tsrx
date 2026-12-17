import { computed } from '@markless/core';
import { loadNotes } from '#shared/notes.ts';

export default function Notes() @{
	const notes = computed(async () => await loadNotes());

	<main>
		<h1>Notes</h1>
		@try {
			<ul>
				@for (const note of notes; key note.id) {
					<li>{note.body}</li>
				}
			</ul>
		} @pending {
			<p>Loading notes…</p>
		} @catch (error) {
			<p>Could not load the notes: {error.message}</p>
		}
	</main>
}
