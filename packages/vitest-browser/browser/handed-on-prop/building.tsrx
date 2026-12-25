import { state } from '@markless/core';
import { Library, RelayLibrary } from './library.tsrx';

export function Building({ books, name }: { readonly books: readonly string[]; readonly name: string }) @{
	let taken = state('none');
	<article>
		<Library books={books} name={`${name}-deep`} />
		<RelayLibrary books={books} name={`${name}-relay`} onTake={(book) => { taken = book; }} />
		<output data-picked={`${name}-taken`}>{taken}</output>
	</article>
}
