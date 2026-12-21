import { state } from '@markless/core';
import { ChoiceArm } from '../src/choice-arm.tsrx';
import { ChoicePanel } from '../src/choice-panel.tsrx';

export default function CallbackInArmPage() @{
	let log = state('');
	let items = state([{ id: 'a' }, { id: 'b' }]);
	<main>
		<ChoiceArm name="one" onPick={(id: string) => (log = `${log}one ${id};`)} />
		<ChoicePanel name="deep" onPick={(id: string) => (log = `${log}panel ${id};`)} />
		<ul>
			@for (const item of items; key item.id) {
				<li><ChoiceArm name={item.id} onPick={(id: string) => (log = `${log}row ${item.id} ${id};`)} /></li>
			}
		</ul>
		<output data-picked>{log}</output>
	</main>
}
