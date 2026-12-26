import { state } from '@markless/core';
import { core, greet, marker, renamed } from '../lib/relay.ts';

function relayed(name: string): string {
	let out = '';
	for (const part of [marker, renamed, greet(name), core.marker]) out += (out ? ' / ' : '') + part;
	return out;
}

export default function App() @{
	let name = state('phone');
	let shown = state('none');
	<main>
		<h1>Relayed</h1>
		<p>Shown: {shown}</p>
		<button onClick={() => (shown = relayed(name))}>Relay</button>
	</main>
}
