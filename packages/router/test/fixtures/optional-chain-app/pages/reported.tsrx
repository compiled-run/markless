import { computed, state } from '@markless/core';

export default function Reported() @{
	const me = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, 20));
		return { name: 'Kody', imageKey: 'kody.png' } as { name: string; imageKey: string | null } | null;
	});
	let confirming = state(false);

	<main>
		@try {
			<form>
				@if (me?.imageKey) {
					<button type="button" data-press onClick={() => (confirming = true)}>
						{confirming ? 'Are you sure?' : 'Delete'}
					</button>
				}
			</form>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
