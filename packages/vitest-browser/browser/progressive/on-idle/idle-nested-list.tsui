import { state } from '@markless/core';

type Shelf = { id: string; books: { id: string; title: string }[] };

export function App() @{
	let shelves = state([] as Shelf[]);

	<main data-shelves onIdle={() => (shelves = [{ id: 'first', books: [{ id: 'one', title: 'Emma' }, { id: 'two', title: 'Dune' }] }])}>
		@for (const shelf of shelves; key shelf.id) {
			<section data-shelf={shelf.id}>
				@for (const book of shelf.books; key book.id) {
					<p data-book={book.id}>{book.title}</p>
				}
			</section>
		}
	</main>
}
