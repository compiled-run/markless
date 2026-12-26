import { state } from '@markless/core';

type Item = { readonly id: number; readonly name: string };

function Entry({ item }: { readonly item: Item }) @{
	let open = state(false);

	<li>
		<button onClick={() => (open = !open)}>toggle</button>
		@if (open) {
			<b>{item.name}</b>
		}
	</li>
}

function Detail({ name }: { readonly name: string }) @{
	let open = state(false);

	<span>
		<button onClick={() => (open = !open)}>toggle</button>
		@if (open && name.length > 5) {
			<b>long</b>
		} @else if (open) {
			<>{name}</>
		}
	</span>
}

export default function Opened() @{
	let items = state<Item[]>([{ id: 1, name: 'Ann' }]);

	<main data-page="opened">
		<button data-rename onClick={() => (items = items.map((item) => ({ ...item, name: item.name + '!' })))}>Rename</button>
		<button data-append onClick={() => (items = [...items, { id: 2, name: 'Bob' }])}>Add</button>
		<ul data-entries>
			@for (const item of items; key item.id) {
				<Entry item={item} />
			}
		</ul>
		<ul data-details>
			@for (const item of items; key item.id) {
				<li><Detail name={item.name} /></li>
			}
		</ul>
	</main>
}
