import { computed, state } from '@markless/core';

export default function AsyncInline() @{
	const me = computed(async () => ({ name: 'Kody', imageKey: 'k' as string | null }));
	let presses = state(0);
	<main>
		@try {
			<div>
				<p>{me.name}</p>
				@if (me && me.imageKey) {
					<button type="button" data-press onClick={() => presses++}>Delete</button>
				}
				<span data-presses>{presses}</span>
			</div>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
