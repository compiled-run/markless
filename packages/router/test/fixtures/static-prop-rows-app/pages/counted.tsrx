import { state } from '@markless/core';
import Tally from '../components/tally.tsrx';

export default function Counted() @{
	let books = state([
		{ isbn: 'c-1', title: 'First' },
		{ isbn: 'c-2', title: 'Second' },
	]);
	let sold = state(0);
	<main data-page="counted">
		<button data-sell onClick={() => sold++}>sell</button>
		<button data-add onClick={() => (books = [...books, { isbn: 'c-3', title: 'Third' }])}>add</button>
		<button data-rename onClick={() => (books = books.map((book) => ({ ...book, title: book.title + '!' })))}>
			rename
		</button>
		<ul>
			@for (const book of books; key book.isbn) {
				<li>
					<Tally label={book.isbn}>{book.title}</Tally>
					<span data-sold>{sold} so far</span>
					<em data-line>
						{book.title}
						:
						{sold > 1 ? 'many' : 'few'}
						&amp;
						{sold}
					</em>
				</li>;
			}
		</ul>
	</main>;
}
