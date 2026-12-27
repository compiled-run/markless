import { state } from '@markless/core';
import { Link } from '@markless/router';

export default function Guide() @{
	let open = state(false);
	let last = state('nothing yet');
	<main>
		<title>Guide</title>
		<h1>Guide page</h1>
		<button onClick={() => (open = !open)}>Steps</button>
		<p>Last {last}</p>
		<div
			overlay
			role="dialog"
			hidden={open !== true}
			onDismiss={(event) => {
				last = event.detail.reason;
				open = false;
			}}
		>
			<p>Step one</p>
			<Link href="/help">Open help page</Link>
		</div>
	</main>
}
