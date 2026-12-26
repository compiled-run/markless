import { state } from '@markless/core';
import Card from './card.tsrx';

export default function Page() @{
	let names = state<readonly string[]>([]);

	<main>
		<Card name="Eve" />
		<button type="button" onClick={() => (names = ['Ada', 'Bo'])}>Add</button>
		<ul>
			@for (const name of names; key name) {
				<li><Card name={name} /></li>
			}
		</ul>
	</main>
}
