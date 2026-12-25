import { state } from '@markless/core';
import { TallyPanel } from '../../components/panels.tsrx';

export default function Tallies() @{
	let shown = state(false);
	let people = state([
		{ id: 1, name: 'ada' },
		{ id: 2, name: 'bo' },
	]);
	<main>
		<button type="button" data-toggle onClick={() => (shown = !shown)}>Toggle</button>
		<button type="button" data-add onClick={() => (people = [...people, { id: 3, name: 'cy' }])}>Add</button>
		<TallyPanel open={shown} label="top" />
		<TallyPanel open={shown} label="second" />
		<ul>
			@for (const person of people; key person.id) {
				<li><TallyPanel open={shown} label={person.name} /></li>
			}
		</ul>
	</main>
}
