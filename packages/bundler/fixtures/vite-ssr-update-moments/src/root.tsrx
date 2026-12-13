import { state } from '@markless/core';
import { List } from './list.tsrx';
import { Outer } from './outer.tsrx';

const GROUPS = [{ id: 'row1' }, { id: 'row2' }];

export function App() @{
	let tag = state('plain');

	<main>
		<button class="retag" onClick={() => (tag = 'fancy')}>retag</button>
		<List name="one" tag={tag} />
		<List name="two" tag="still" />
		<Outer />
		@for (const group of GROUPS; key group.id) {
			<List name={group.id} tag="still" />
		}
	</main>
}
