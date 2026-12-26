import { state } from '@markless/core';

type Item = { key: string; label: string; kind: string; tags: Array<string> };
const item = (key: string, label: string): Item => ({ key, label, kind: key, tags: [label] });
const renamed = (each: Item): Item => (each.key === 'b' ? { ...each, label: 'Bee', kind: 'x', tags: ['Bee'] } : each);

export default function HandlerRow() @{
	let shown = state(true);
	let open = state(false);
	let picked = state('');
	let list = state<Array<Item>>([item('a', 'A'), item('b', 'B')]);

	<article>
		<button type="button" data-open onClick={() => (open = !open)}>open</button>
		<button type="button" data-shown onClick={() => (shown = !shown)}>shown</button>
		<button type="button" data-add onClick={() => (list = [...list, item('c', 'C')])}>add</button>
		<button type="button" data-add-later onClick={() => (list = [...list, item('d', 'D')])}>add later</button>
		<button type="button" data-rename onClick={() => (list = list.map(renamed))}>rename</button>
		<button type="button" data-reorder onClick={() => (list = [...list].reverse())}>reorder</button>
		<button type="button" data-remove onClick={() => (list = list.filter((each) => each.key !== 'a'))}>remove</button>
		<p data-picked>{picked}</p>
		@if (shown) {
			<>
				@if (open) {
					<ul data-list>
						@for (const row of list; key row.key) {
							<li data-row><button type="button" data-pick={row.key} onClick={() => (picked = row.key)}>{row["label"] ?? ""}</button></li>
						}
					</ul>
				}
			</>
		}
	</article>
}
