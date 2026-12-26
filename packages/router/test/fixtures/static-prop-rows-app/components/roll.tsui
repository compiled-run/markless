import { state } from '@markless/core';

type Item = { readonly id: number; readonly name: string };

function Entry({ item }: { readonly item: Item }) @{
	let taps = state(0);

	<li><button onClick={() => taps++}>{item.name} {taps}</button></li>;
}

export function Roll() @{
	let items = state<Item[]>([{ id: 1, name: 'x1' }]);
	const add = () => {
		const id = items.length + 1;
		items = [...items, { id, name: `x${id}` }];
	};

	<section data-imported>
		<button data-add onClick={add}>add</button>
		<ul>
			@for (const item of items; key item.id) {
				<Entry item={item} />;
			}
		</ul>
	</section>;
}
