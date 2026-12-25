import { state } from '@markless/core';

function Done({ label, onDone }: { readonly label: string; readonly onDone: () => void }) @{
	<button data-done data-label={label} onClick={() => onDone()}>done</button>
}

function Panel() @{
	let panel = state('gone');
	let member = state(false);
	<div>
		<button data-open onClick={() => (panel = 'open')}>open</button>
		<button data-member onClick={() => (member = !member)}>member</button>
		@if (panel !== 'gone') {
			<div>
				@if (member) {
					<p data-who>
						<Done label={panel} onDone={() => (panel = 'member done')} />
					</p>
				} @else {
					<Done label={panel} onDone={() => (panel = 'closed')} />
				}
			</div>
		}
		<p data-state>{panel}</p>
	</div>
}

function Wrap() @{
	<section><Panel /></section>
}

export default function OneFilePage() @{
	<main>
		<Wrap />
		<aside><Panel /></aside>
	</main>
}
