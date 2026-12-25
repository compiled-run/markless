import { computed, state } from '@markless/core';
import { loadNote } from '../src/notes.ts';

export default function Draft() @{
	const note = computed(async () => await loadNote());
	let draft = state('');

	<main data-page="draft">
		<input aria-label="Draft" value={draft} onInput={(event) => { draft = (event.target as HTMLInputElement).value; }} data-draft />
		<button type="button" data-send onClick={() => {
			fetch('/api/note', { method: 'POST', body: new URLSearchParams({ title: draft }) }).then(() => { draft = ''; });
		}}>Send</button>
		<p data-state>{draft}</p>
		@try {
			<p data-saves>{note.saves}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
