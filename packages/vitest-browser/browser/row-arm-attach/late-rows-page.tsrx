import { state } from '@markless/core';
import LateRowLink from './served-late-row-link.tsrx';

export default function LateRowsPage() @{
	let returning = state('');
	const rows = [
		{ key: 'a', title: 'Alpha' },
		{ key: 'b', title: 'Beta' },
		{ key: 'c', title: 'Gamma' },
	];

	<main>
		<button type="button" data-return="b" onClick={() => (returning = 'b')}>return to b</button>
		<ul>
			@for (const row of rows; key row.key) {
				<LateRowLink row={row} returning={returning} />
			}
		</ul>
	</main>
}
