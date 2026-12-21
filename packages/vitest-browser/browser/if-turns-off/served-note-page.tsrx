import { state } from '@markless/core';
import { Notice, type Note } from './note-page.tsrx';

export default function ServedNotePage() @{
	let note = state<Note | null>({ id: 'n0', kind: 'bad', heading: '', body: 'Failed' });

	<main>
		<button type="button" data-post onClick={() => (note = { id: 'n1', kind: 'good', heading: 'Saved', body: 'All done' })}>Post</button>
		<Notice note={note} />
	</main>
}
