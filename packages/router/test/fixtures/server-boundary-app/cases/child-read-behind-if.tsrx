import { computed } from '@markless/core';
import { NotePanel } from '../components/note-panel.tsrx';
import { listNotes } from '../server/notes.ts';

export default function ChildReadBehindIf() @{
	const notes = computed(async () => listNotes());

	@try {
		@if (notes.length > 0) {
			<main>
				<NotePanel name="first" />
				<button type="button" data-save onClick={() => fetch('/api/rows', { method: 'POST' })}>{'Add'}</button>
			</main>
		} @else {
			<main>
				<NotePanel name="none" />
			</main>
		}
	} @pending {
		<p>Loading</p>
	}
}
