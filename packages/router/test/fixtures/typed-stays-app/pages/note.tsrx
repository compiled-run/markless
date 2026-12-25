import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { loadNote } from '../src/notes.ts';

export default function Note({ url }: PageProps) @{
	const note = computed(async () => await loadNote());
	const said = url.searchParams.get('said') ?? 'nothing';

	<main data-page="note">
		<p data-said>{said}</p>
		<button type="button" data-export onClick={async () => { await fetch('/api/note?slow'); }}>Export</button>
		@try {
			<form method="post" action="/api/note" data-form>
				<input name="title" aria-label="Title" value={note.title} data-title />
				<input type="checkbox" name="done" aria-label="Done" checked={note.done} data-done />
				<textarea name="remark" aria-label="Remark" value={note.title} data-remark></textarea>
				<select name="kind" aria-label="Kind" value={note.done ? 'b' : 'a'} data-kind>
					<option value="a">A</option>
					<option value="b">B</option>
					<option value="c">C</option>
				</select>
				<button data-save>Save</button>
				<button formaction="/api/note?to=/note?said=saved" data-save-said>Save and say so</button>
				<p data-saves>{note.saves}</p>
			</form>
		} @pending {
			<p>Loading</p>
		} @catch (error) {
			<p data-error>{error.message}</p>
		}
		@try {
			<>
				{note.title}
				<input name="loose" aria-label="Loose" data-loose />
				<ul>
					@for (const line of [{ id: 1, text: note.title }]; key line.id) {
						<li><input aria-label="Line" value={line.text} data-row /></li>
					}
				</ul>
			</>
		} @pending {
			<p>Loading</p>
		}
		@try {
			<label>
				Beside
				<input aria-label="Beside" value={note.title} data-beside />
			</label>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
