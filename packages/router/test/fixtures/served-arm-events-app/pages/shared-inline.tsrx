import { computed, state } from '@markless/core';
import { viewer } from '../components/viewer.tsrx';

export default function SharedInline() @{
	const data = computed(async () => ({ title: 'Kody' }));
	let presses = state(0);
	<main>
		@try {
			<div>
				<p>{data.title}</p>
				@if (viewer.signedIn) {
					<button type="button" data-press onClick={() => presses++}>Delete</button>
				}
				<span data-presses>{presses}</span>
			</div>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
