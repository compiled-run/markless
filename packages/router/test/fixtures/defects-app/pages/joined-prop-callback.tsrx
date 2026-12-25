import { state } from '@markless/core';
import { JoinedChoice, JoinedLabel } from '../src/joined-choice.tsrx';

export default function JoinedPropCallbackPage() @{
	let log = state('');
	let name = state('plum');
	<main>
		<button type="button" data-rename onClick={() => (name = 'pear')}>rename</button>
		<JoinedLabel name={name} />
		<JoinedChoice name={name} onPick={(id: string) => (log = `${log}${id};`)} />
		<output data-picked>{log}</output>
	</main>
}
