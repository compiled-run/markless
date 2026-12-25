import { computed } from '@markless/core';
import { NoteReader } from '../components/note-reader.tsrx';
import { listNotes, newestNote } from '../server/notes.ts';

export default function ChildReadLoaded() @{
	const newest = computed(async () => newestNote());
	const notes = computed(async () => listNotes());

	<main>
		@try {
			<section data-newest>
				<NoteReader name={newest.id} />
			</section>
		} @pending {
			<p>Loading</p>
		}
		@try {
			<ul data-rows>
				@for (const row of notes; key row.id) {
					<li>
						<NoteReader name={row.title} />
					</li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" data-save onClick={() => fetch('/api/rows', { method: 'POST' })}>{'Add'}</button>
	</main>
}
