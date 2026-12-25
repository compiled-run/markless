import { shared, state } from '@markless/core';

export const notes = shared(() => {
	let rows = state<readonly { readonly id: string; readonly text: string }[]>([]);
	let label = state('none');
	return {
		rows,
		label,
		load() {
			rows = [{ id: 'a', text: 'first' }, { id: 'b', text: 'second' }];
			label = 'two notes';
		},
	};
});

export function Notes() @{
	const n = notes();
	<section data-notes>
		<p>{n.label}</p>
		@if (n.rows.length > 0) {
			<p>some</p>
		}
		<ul>
			@for (const note of n.rows; key note.id) {
				<li>{note.text}</li>
			}
		</ul>
		<button type="button" data-load onClick={() => n.load()}>load</button>
	</section>
}
