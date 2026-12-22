import { state } from '@markless/core';
import Tally from '../components/tally.tsrx';

type Book = { readonly isbn: string; readonly title: string; readonly note: string };

export default function Beside() @{
	let books = state<Book[]>([
		{ isbn: 'b-1', title: 'First', note: '' },
		{ isbn: 'b-2', title: 'Second', note: '' },
	]);
	let sold = state(0);

	<main data-page="beside">
		<button data-sell onClick={() => sold++}>sell</button>
		<button data-add onClick={() => (books = [...books, { isbn: 'b-3', title: 'Third', note: '' }])}>add</button>
		<button data-rename onClick={() => (books = books.map((book) => ({ ...book, title: book.title + '!' })))}>
			rename
		</button>
		<button data-note onClick={() => (books = books.map((book) => ({ ...book, note: book.note ? '' : 'new' })))}>
			note
		</button>
		<ul data-before>
			@for (const book of books; key book.isbn) {
				<li>{book.title} by <Tally label={book.isbn}>{book.title}</Tally></li>
			}
		</ul>
		<ul data-after>
			@for (const book of books; key book.isbn) {
				<li><Tally label={book.isbn}>{book.title}</Tally> {book.title}: {sold} sold</li>
			}
		</ul>
		<ul data-around>
			@for (const book of books; key book.isbn) {
				<li>
					{book.note}
					<Tally label={book.isbn}>{book.title}</Tally>
					{book.note}
					<p>{book.title} <b>{sold}</b> sold</p>
				</li>
			}
		</ul>
	</main>
}
