import { state } from '@markless/core';

function Badge({ label }) @{
	<b class="badge">{label}</b>
}

export function App() @{
	let items = state([{ id: 'one', tags: ['new'] }, { id: 'two', tags: [] }]);

	<main>
		<button data-add onClick={() => items = [...items, { id: 'three', tags: [] }]}>Add</button>
		<button data-drop onClick={() => items = [...items].slice(1)}>Drop</button>
		<button data-reverse onClick={() => items = [...items].reverse()}>Reverse</button>
		<ul>
			@for (const item of items; key item.id) {
				<li data-row={item.id}><Badge label={item.id} /><p>@for (const tag of item.tags; key tag) { <i>{tag}</i> } @empty { <i>no tags</i> }</p><button data-delete onClick={() => items = [...items].filter((each) => each.id !== item.id)}>x</button></li>
			}
		</ul>
	</main>
}
