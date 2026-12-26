import { state } from '@markless/core';
import { inTheGlobal, joined, onTheGlobal, tried } from '../lib/checked-globals.ts';

export default function App() @{
	let shown = state('none');
	<main>
		<h1>Checked</h1>
		<p>Shown: {shown}</p>
		<button onClick={() => (shown = [joined(), onTheGlobal(), inTheGlobal(), tried()].join(' / '))}>Check</button>
	</main>
}
