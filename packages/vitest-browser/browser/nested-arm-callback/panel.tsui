import { state } from '@markless/core';

function Done({ onDone }: { readonly onDone: () => void }) @{
	<button data-done onClick={() => onDone()}>done</button>
}

export function Panel() @{
	let panel = state('gone');
	let member = state(false);
	<div>
		<button data-open onClick={() => (panel = 'open')}>open</button>
		<button data-member onClick={() => (member = !member)}>member</button>
		@if (panel !== 'gone') {
			<div>
				@if (member) {
					<p data-who>member</p>
				} @else {
					<Done onDone={() => (panel = 'closed')} />
				}
			</div>
		}
		<p data-state>{panel}</p>
	</div>
}
