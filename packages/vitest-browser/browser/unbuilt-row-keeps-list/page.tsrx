import { state } from '@markless/core';

function Badge({ label }) @{
	<b class="badge">{label}</b>
}

function Mark({ label }) @{
	<i class="mark">{label}</i>
}

export function App() @{
	let items = state([{ id: 'one' }, { id: 'two' }]);

	<main>
		<button data-add onClick={() => items = [...items, { id: 'three' }]}>Add</button>
		<button data-drop onClick={() => items = [...items].slice(1)}>Drop</button>
		<button data-reverse onClick={() => items = [...items].reverse()}>Reverse</button>
		<ul>
			@for (const item of items; key item.id) {
				<li data-row={item.id}><Badge label={item.id} /><Mark label={item.id} /><button data-delete onClick={() => items = [...items].filter((each) => each.id !== item.id)}>x</button></li>
			}
		</ul>
	</main>
}
