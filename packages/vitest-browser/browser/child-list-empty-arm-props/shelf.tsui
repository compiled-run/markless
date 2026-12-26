import { state } from '@markless/core';

export function Shelf({ name, first }: { readonly name: string; readonly first: string[] }) @{
	let books = state<string[]>(first);
	<div>
		<button type="button" data-add="" onClick={() => (books = ['emma'])}>add</button>
		<button type="button" data-clear="" onClick={() => (books = [])}>clear</button>
		<ul>
			@for (const book of books; key book) {
				<li data-book="">{book}</li>
			} @empty {
				<li data-none="">No {name}</li>
			}
		</ul>
	</div>
}
