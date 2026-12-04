import { computed, state } from '@markless/core';

type Item = { key: string; label: string; kind: string; tags: Array<string> };
type Group = { key: string; label: string; rows: Array<Item> };
const item = (key: string, label: string): Item => ({ key, label, kind: key, tags: [label] });
const renamed = (each: Item): Item => (each.key === 'b' ? { ...each, label: 'Bee', kind: 'x', tags: ['Bee'] } : each);
const grouped = (rows: Array<Item>): Array<Group> => [
	{ key: 'first', label: 'First', rows: rows.slice(0, 1) },
	{ key: 'rest', label: 'Rest', rows: rows.slice(1) },
];

export default function GroupRows() @{
	let shown = state(true);
	let open = state(false);
	let list = state<Array<Item>>([item('a', 'A'), item('b', 'B')]);
	const groups = computed(() => grouped(list));

	<article>
		<button type="button" data-open onClick={() => (open = !open)}>open</button>
		<button type="button" data-shown onClick={() => (shown = !shown)}>shown</button>
		<button type="button" data-add onClick={() => (list = [...list, item('c', 'C')])}>add</button>
		<button type="button" data-add-later onClick={() => (list = [...list, item('d', 'D')])}>add later</button>
		<button type="button" data-rename onClick={() => (list = list.map(renamed))}>rename</button>
		<button type="button" data-reorder onClick={() => (list = [...list].reverse())}>reorder</button>
		<button type="button" data-remove onClick={() => (list = list.filter((each) => each.key !== 'a'))}>remove</button>
		@if (shown) {
			<>
				@if (open) {
					<ul data-list>
						@for (const group of groups; key group.key) {
							<li>
								<h3>{group.label}</h3>
								<ul>
									@for (const row of group.rows; key row.key) {
										<li data-row>{row.label}</li>
									}
								</ul>
							</li>
						}
					</ul>
				}
			</>
		}
	</article>
}
