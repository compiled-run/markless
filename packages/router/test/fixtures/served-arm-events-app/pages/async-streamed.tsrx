import { computed, state } from '@markless/core';
import Presser from '../components/presser.tsrx';

export default function AsyncStreamed() @{
	const me = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, 300));
		return { name: 'Kody', imageKey: null as string | null };
	});
	let presses = state(0);
	<main>
		@try {
			<div>
				@if (me) {
					@if (me.imageKey) {
						<Presser />
					} @else {
						<button type="button" data-press onClick={() => presses++}>Add photo</button>
					}
				}
				<span data-presses>{presses}</span>
			</div>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
