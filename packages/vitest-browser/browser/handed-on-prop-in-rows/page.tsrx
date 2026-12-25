import { state } from '@markless/core';
import { Library } from '../handed-on-prop/library.tsrx';
import { Floor, ShelfFloor, Wing } from './floor.tsrx';

const row = (id: string, books: string[]) => ({ id, books, plain: `plain-${id}`, wing: `wing-${id}`, floor: `floor-${id}`, shelves: `shelves-${id}` });

export default function Page() @{
	let rows = state([row('a', ['red']), row('b', ['blue', 'green'])]);
	<main>
		<button data-add="" onClick={() => { rows = [...rows, row('c', ['new']), row('d', ['last', 'one'])]; }}>add</button>
		<ul>@for (const row of rows; key row.id) { <li><Library books={row.books} name={row.plain} /></li> }</ul>
		<ul>@for (const row of rows; key row.id) { <li><Wing id={row.wing} books={row.books} /></li> }</ul>
		<ul>@for (const row of rows; key row.id) { <li><Floor id={row.floor} books={row.books} /></li> }</ul>
		<ul>@for (const row of rows; key row.id) { <li><ShelfFloor id={row.shelves} books={row.books} /></li> }</ul>
	</main>
}
