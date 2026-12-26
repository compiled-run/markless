import { state } from '@markless/core';
import { cheer } from '../lib/kit-user.ts';

export default function App() @{
	let shown = state('none');
	<main>
		<h1>Namespace</h1>
		<p>Shown: {shown}</p>
		<button onClick={() => (shown = cheer('go'))}>Cheer</button>
	</main>
}
