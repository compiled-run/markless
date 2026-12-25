import { state } from '@markless/core';

export default function Basket() @{
	let fruit = state([
		{ id: 1, name: 'pear' },
		{ id: 2, name: 'fig' },
	]);
	let unit = state('kg');
	let picked = state('none');
	<main>
		<button type="button" data-unit onClick={() => { unit = unit === 'kg' ? 'lb' : 'kg'; }}>Unit</button>
		<button type="button" data-clear onClick={() => { fruit = []; }}>Clear</button>
		<button type="button" data-add onClick={() => { fruit = [...fruit, { id: 3, name: 'plum' }]; }}>Add</button>
		<ul>
			@for (const item of fruit; key item.id) {
				<li><button type="button" data-pick onClick={() => { picked = item.name; }}>{item.name}</button> <b>{unit}</b> <i>{picked}</i> <u>{fruit.length}</u></li>
			} @empty {
				<li>no fruit, sold by {unit}</li>
			}
		</ul>
	</main>
}
