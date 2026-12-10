import { state } from '@markless/core';
import { firstRows, record, withAdded, withoutFirst } from './row-attach-log.ts';

// attach reads the row; onIdle starts it on a server-drawn row and puts the list on the resume renderer.
export function App() @{
	let rows = state(firstRows());

	<main>
		<button data-op="add" onClick={() => rows = withAdded(rows)}>Add</button>
		<button data-op="drop" onClick={() => rows = withoutFirst(rows)}>Drop</button>
		<ul>
			@for (const row of rows; key row.id) {
				<li onIdle={() => {}} attach={record(row.id)}>{row.text}</li>
			}
		</ul>
	</main>
}
