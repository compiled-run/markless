import { state } from '@markless/core';
import { FixedPanel } from '../../components/fixed-panel.tsrx';
import { CounterPanel, NestedPanel, PickPanel, TagRowsPanel, TallyPanel } from '../../components/panels.tsrx';

const FRUITS = [{ id: 'f', name: 'fig', tone: 'blue' }];

export default function Fixed() @{
	let picked = state('');
	const names = ['ada', 'bo'];
	<main>
		<output data-picked>{picked}</output>
		<FixedPanel open={true} />
		<FixedPanel />
		<CounterPanel open={true} label="fixed" />
		<CounterPanel open={false} label="never" />
		<NestedPanel open={true} deep={true} label="fixed" />
		<TagRowsPanel open={true} fruits={FRUITS} />
		<PickPanel open={true} id="fixed" onPick={(id: string) => (picked = `${picked}${id};`)} />
		<ul>
			@for (const name of names; key name) {
				<li><CounterPanel open={true} label={name} /><TallyPanel open={true} label={name} /></li>
			}
		</ul>
	</main>
}
