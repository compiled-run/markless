import { state } from '@markless/core';
import { send } from 'stream-body';

export default function App() @{
	let shown = state('none');
	<main>
		<h1>Dependency global</h1>
		<p>Sent: {shown}</p>
		<button onClick={() => (shown = send('hello'))}>Send</button>
	</main>
}
