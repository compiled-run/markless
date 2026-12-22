import { state } from '@markless/core';
import { FarPickPanel } from '../../components/far-panel.tsrx';
import { Middle } from '../../components/middle.tsrx';
import { CounterPanel, IconPanel, NestedPanel, PickPanel } from '../../components/panels.tsrx';

export default function Rows() @{
	let shown = state(false);
	let deep = state(false);
	let picked = state('');
	let people = state([
		{ id: 1, name: 'ada', far: 'ada-far' },
		{ id: 2, name: 'bo', far: 'bo-far' },
	]);
	<main>
		<button type="button" data-toggle onClick={() => (shown = !shown)}>Toggle</button>
		<button type="button" data-deep onClick={() => (deep = !deep)}>Deep</button>
		<button type="button" data-add onClick={() => (people = [...people, { id: 3, name: 'cy', far: 'cy-far' }])}>Add</button>
		<output data-picked>{picked}</output>
		<ul>
			@for (const person of people; key person.id) {
				<li>
					<IconPanel open={shown} label={person.name} />
					<CounterPanel open={shown} label={person.name} />
					<NestedPanel open={shown} deep={deep} label={person.name} />
					<Middle open={shown} label={person.far} />
					<PickPanel open={shown} id={person.name} onPick={(id: string) => (picked = `${picked}${id}${person.id};`)} />
					<FarPickPanel open={shown} id={person.far} onPick={(id: string) => (picked = `${picked}${id}${person.id};`)} />
				</li>
			}
		</ul>
	</main>
}
