import { state } from '@markless/core';

export function Toggle() @{
	let open = state(false);
	<div>
		<button data-toggle onClick={() => (open = !open)}>toggle</button>
		<p data-panel hidden={!open}>panel</p>
	</div>
}
