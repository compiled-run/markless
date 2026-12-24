import { state } from '@markless/core';

function Done({ label, onDone }: { readonly label: string; readonly onDone: () => void }) @{
	<button data-done data-label={label.toUpperCase()} onClick={() => onDone()}>done</button>
}

export function LoudPanel() @{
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
					<Done label={panel} onDone={() => (panel = 'closed')} />
				}
			</div>
		}
		<p data-state>{panel}</p>
	</div>
}
