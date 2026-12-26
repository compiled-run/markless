import { state } from '@markless/core';

function Badge({ label }: { readonly label: string }) @{
	<b data-badge>{label.toUpperCase()}</b>
}

export function Panel() @{
	let panel = state('closed');
	let member = state(false);
	<div>
		<button data-open onClick={() => (panel = 'open')}>open</button>
		<button data-close onClick={() => (panel = 'closed')}>close</button>
		<button data-member onClick={() => (member = !member)}>member</button>
		@if (member) {
			<p data-who>member</p>
		} @else {
			<Badge label={panel} />
		}
	</div>
}
