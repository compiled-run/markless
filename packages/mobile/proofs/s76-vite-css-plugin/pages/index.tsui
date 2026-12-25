import { state } from '@markless/core';

export default function Harbour() @{
	let open = state(false);
	<main class="page">
		<title>Harbour notes</title>
		<h1 class="heading">Harbour notes</h1>
		<p class="body">Set in Lato from the public folder</p>
		<button class="action" onClick={() => (open = !open)}>{open ? 'Hide tide times' : 'Show tide times'}</button>
		<p class={open ? 'unprocessed open' : 'unprocessed'}>High water at 06:12</p>
	</main>
}
