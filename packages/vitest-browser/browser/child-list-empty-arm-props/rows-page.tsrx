import { state } from '@markless/core';
import { Shelf } from './shelf.tsrx';

export function RowsPage() @{
	let sections = state([{ id: 1, name: 'fiction', books: [] as string[] }, { id: 2, name: 'travel', books: ['dune'] }]);
	<main>
		<button type="button" data-rename="" onClick={() => (sections = sections.map((section) => ({ ...section, name: `old ${section.name}` })))}>
			rename
		</button>
		@for (const section of sections; key section.id) {
			<section><Shelf name={section.name} first={section.books} /></section>
		}
	</main>
}
