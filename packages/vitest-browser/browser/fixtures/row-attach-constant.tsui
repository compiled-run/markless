import { state } from '@markless/core';
import { firstRows, record, withAdded, withoutFirst } from './row-attach-log.ts';

// A constant argument reads nothing from the row.
export function App() @{
	let rows = state(firstRows());

	<main>
		<button data-op="add" onClick={() => rows = withAdded(rows)}>Add</button>
		<button data-op="drop" onClick={() => rows = withoutFirst(rows)}>Drop</button>
		<ul>
			@for (const row of rows; key row.id) {
				<li onIdle={() => {}} attach={record('const')}>{row.text}</li>
			}
		</ul>
	</main>
}
