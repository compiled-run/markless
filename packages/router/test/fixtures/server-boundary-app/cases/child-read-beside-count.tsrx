import { computed } from '@markless/core';
import { NoteReader } from '../components/note-reader.tsrx';
import { listNotes } from '../server/notes.ts';

export default function ChildReadBesideCount() @{
	const notes = computed(async () => listNotes());

	<main>
		@try {
			<section>
				<p data-count>{notes.length - 1}</p>
				<NoteReader name={notes[0].title} />
			</section>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" data-save onClick={() => fetch('/api/rows', { method: 'POST' })}>{'Add'}</button>
	</main>
}
