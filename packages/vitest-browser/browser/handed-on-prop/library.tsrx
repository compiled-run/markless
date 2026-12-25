import { state } from '@markless/core';
import { Pair, Shelf } from './shelf.tsrx';

type Books = readonly string[];

export function Library({ books, name }: { readonly books: Books; readonly name: string }) @{
	let picked = state('none');
	<section>
		<Shelf books={books} name={name} onPick={(book) => { picked = book; }} />
		<output data-picked={name}>{picked}</output>
	</section>
}

export function OpenLibrary({ books, name }: { readonly books: Books; readonly name: string }) @{
	let picked = state('none');
	let open = state(false);
	<section>
		<button data-open={name} onClick={() => { open = true; }}>open</button>
		@if (open) {
			<Shelf books={books} name={name} onPick={(book) => { picked = book; }} />
		}
		<output data-picked={name}>{picked}</output>
	</section>
}

export function RowsLibrary({ books, name }: { readonly books: Books; readonly name: string }) @{
	let picked = state('none');
	const floors = state([{ id: 'rows-one' }, { id: 'rows-two' }]);
	<section>
		@for (const floor of floors; key floor.id) {
			<Shelf books={books} name={floor.id} onPick={(book) => { picked = `${floor.id}: ${book}`; }} />
		}
		<output data-picked={name}>{picked}</output>
	</section>
}

export function RelayLibrary({ books, name, onTake }: {
	readonly books: Books;
	readonly name: string;
	readonly onTake: (picked: string) => void;
}) @{
	<Shelf books={books} name={name} onPick={(book) => onTake(`relay ${book}`)} />
}

export function PairLibrary({ name, onTake }: { readonly name: string; readonly onTake: (picked: string) => void }) @{
	let ended = state(0);
	<section>
		<Pair name={name} onTake={onTake} onEnd={() => { ended += 1; }} />
		<output data-picked={`${name}-ended`}>{ended}</output>
	</section>
}
