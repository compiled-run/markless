import { state } from '@markless/core';
import RowLink from './row-link.tsrx';

export default function RowsPage() @{
	let returning = state('');
	let presses = state(0);
	const rows = [
		{ key: 'a', title: 'Alpha' },
		{ key: 'b', title: 'Beta' },
		{ key: 'c', title: 'Gamma' },
	];

	<main>
		<button type="button" data-return="b" onClick={() => (returning = 'b')}>return to b</button>
		<button type="button" data-return="c" onClick={() => (returning = 'c')}>return to c</button>
		<button type="button" data-count onClick={() => presses++}>{`pressed ${presses}`}</button>
		<ul>
			@for (const row of rows; key row.key) {
				<RowLink row={row} returning={returning} />
			}
		</ul>
	</main>
}
