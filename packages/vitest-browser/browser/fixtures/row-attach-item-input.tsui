import { state } from '@markless/core';
import { bumped, firstRows, record } from './row-attach-log.ts';

// The behavior's argument is a field of the row that a write changes.
export function App() @{
	let rows = state(firstRows());

	<main>
		<button data-op="bump" onClick={() => rows = bumped(rows)}>Bump</button>
		<ul>
			@for (const row of rows; key row.id) {
				<li onIdle={() => {}} attach={record(row.n)}>{row.text}</li>
			}
		</ul>
	</main>
}
