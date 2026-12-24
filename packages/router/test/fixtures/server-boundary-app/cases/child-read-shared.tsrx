import { state } from '@markless/core';
import { savedTotal } from '../components/saved-total.tsrx';

function Summary() @{
	const saved = savedTotal();

	@try {
		<p data-summary>{saved.total}</p>
	} @pending {
		<p>Loading</p>
	}
}

export default function ChildReadShared() @{
	const saved = savedTotal();
	let open = state(false);

	<main>
		<Summary />
		<button type="button" data-open onClick={() => (open = !open)}>{'Details'}</button>
		<button type="button" data-save onClick={() => fetch('/api/rows', { method: 'POST' })}>{'Add'}</button>
		@if (open) {
			@try {
				<p data-details>{saved.total}</p>
			} @pending {
				<p>Loading</p>
			}
		}
	</main>
}
