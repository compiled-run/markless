import { state } from '@markless/core';
import Extra from './beside-extra.tsrx';
import Panel from './beside-panel.tsrx';

export default function BesidePage() @{
	let items = state([{ id: 'x', label: 'ex' }, { id: 'y', label: 'why' }]);
	let more = state<string[]>([]);
	<main>
		<button data-add onClick={() => (more = ['1', '2'])}>add</button>
		<button data-grow onClick={() => (items = [...items, { id: 'w', label: 'double' }])}>grow</button>
		<Panel items={items} />
		<ul>
			@for (const one of more; key one) {
				<li><Extra /></li>
			}
		</ul>
	</main>
}
