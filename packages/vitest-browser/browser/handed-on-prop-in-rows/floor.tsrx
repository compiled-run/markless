import { state } from '@markless/core';
import { Library } from '../handed-on-prop/library.tsrx';
import { Shelf } from '../handed-on-prop/shelf.tsrx';

type FloorProps = { readonly id: string; readonly books: readonly string[] };

export function Floor({ id, books }: FloorProps) @{
	const halls = state([{ id: `${id}-one` }, { id: `${id}-two` }]);
	<ul>
		@for (const hall of halls; key hall.id) {
			<li><Library books={books} name={hall.id} /></li>
		}
	</ul>
}

export function ShelfFloor({ id, books }: FloorProps) @{
	let picked = state('none');
	const halls = state([{ id: `${id}-left` }, { id: `${id}-right` }]);
	<ul>
		@for (const hall of halls; key hall.id) {
			<li><Shelf books={books} name={hall.id} onPick={(book) => { picked = `${hall.id}: ${book}`; }} /></li>
		}
		<li><output data-picked={id}>{picked}</output></li>
	</ul>
}

export function Wing({ id, books }: FloorProps) @{
	<div><Library books={books} name={id} /></div>
}
