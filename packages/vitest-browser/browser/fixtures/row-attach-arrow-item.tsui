import { state } from '@markless/core';
import { firstRows, seen, withAdded } from './row-attach-log.ts';

// An inline arrow that reads the row's item, as agent-chat's timeline follow does.
export function App() @{
	let rows = state(firstRows());

	<main>
		<button data-op="add" onClick={() => rows = withAdded(rows)}>Add</button>
		<ul>
			@for (const row of rows; key row.id) {
				<li onIdle={() => {}} attach={(host) => seen(row.id, host)}>{row.text}</li>
			}
		</ul>
	</main>
}
