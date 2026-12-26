import { state } from '@markless/core';

type Shelf = { readonly id: string; readonly name: string };
type Book = { readonly isbn: string; readonly shelfId: string; readonly title: string };

export default function LibraryPage() @{
	let shelves = state<Shelf[]>([{ id: 's1', name: 'One' }]);
	let books = state<Book[]>([{ isbn: 'a', shelfId: 's1', title: 'A' }]);
	<main>
		<button id="shelf" onClick={() => (shelves = [...shelves, { id: 's2', name: 'Two' }])}>shelf</button>
		<button id="book" onClick={() => (books = [...books, { isbn: 'b', shelfId: 's2', title: 'B' }, { isbn: 'c', shelfId: 's1', title: 'C' }])}>book</button>
		<button id="move" onClick={() => (books = books.map((book) => (book.isbn === 'a' ? { ...book, shelfId: 's2' } : book)))}>move</button>
		<section>
			@for (const shelf of shelves; key shelf.id) {
				<article data-shelf={shelf.id}>
					<h2>{shelf.name}</h2>
					<ul>
						@for (const book of books.filter((each) => each.shelfId === shelf.id); key book.isbn) {
							<li>{book.title}</li>
						}
					</ul>
				</article>
			}
		</section>
	</main>
}
