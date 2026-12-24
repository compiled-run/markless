import { state } from '@markless/core';
import { Show } from './show.tsrx';

const group = (name: string) => ({ name, items: ['x', 'y'].map((id) => ({ id, label: name + '-' + id })) });

export default function AddedNestedPage() @{
	let groups = state<ReturnType<typeof group>[]>([]);
	<div>
		<button data-add onClick={() => (groups = [group('a'), group('b')])}>add</button>
		<ul>
			@for (const one of groups; key one.name) {
				<li><ul>@for (const item of one.items; key item.id) { <li><Show label={item.label} /></li> }</ul></li>
			}
		</ul>
	</div>
}
