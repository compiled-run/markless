import { state } from '@markless/core';
import { ChoiceRows } from '../src/choice-rows.tsrx';

export default function CallbackInOwnRowsPage() @{
	let log = state('');
	let items = state([{ id: 'a' }, { id: 'b' }]);
	<main>
		<button type="button" data-add onClick={() => (items = [...items, { id: 'c' }])}>add</button>
		<ChoiceRows items={items} onPick={(id: string) => (log = `${log}${id};`)} />
		<output data-picked>{log}</output>
	</main>
}
