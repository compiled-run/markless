import { state } from '@markless/core';
import { Sheet } from './sheet.tsrx';

export default function Added() @{
	let rows = state<{ id: string }[]>([]);
	<main>
		<button data-show onClick={() => (rows = [{ id: 'other' }, { id: 'only' }])}>show</button>
		<ul>@for (const row of rows; key row.id) { <li><Sheet name={row.id} /></li> }</ul>
	</main>
}
