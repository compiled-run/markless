import { computed, state } from '@markless/core';

export default function Photo() @{
	const me = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, 300));
		return { name: 'Kody', imageKey: 'kody.png' } as { name: string; imageKey: string | null } | null;
	});
	let confirming = state(false);

	<main>
		@try {
			<form>
				@if (me?.imageKey) {
					<button type="button" data-press onClick={() => (confirming = true)}>{confirming ? 'Are you sure?' : 'Delete'}</button>
				} @else {
					<p data-none>no photo</p>
				}
			</form>
		} @pending {
			<p>wait</p>
		} @catch (error) {
			<p data-error>{error.message}</p>
		}
	</main>
}
