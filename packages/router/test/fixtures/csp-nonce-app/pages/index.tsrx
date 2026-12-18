import { state } from '@markless/core';
import { Link } from '@markless/router';

export default function Page() @{
	let presses = state(0);
	<main>
		<h1>Home</h1>
		<button type="button" data-press onClick={() => presses++}>{`pressed ${presses}`}</button>
		<Link href="/streamed" data-to-streamed>Streamed</Link>
	</main>
}
