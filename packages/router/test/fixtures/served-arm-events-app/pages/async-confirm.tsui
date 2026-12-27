import { computed, state } from '@markless/core';

export default function AsyncConfirm() @{
	const me = computed(async () => ({ name: 'Kody', imageKey: 'k' as string | null }));
	let confirming = state(false);
	<main>
		@try {
			<form method="get" action="/done">
				<p>{me.name}</p>
				@if (me && me.imageKey) {
					<button
						type="submit"
						data-press
						onClick={(event) => {
							if (confirming) return;
							event.preventDefault();
							confirming = true;
						}}
					>
						{confirming ? 'Are you sure?' : 'Delete'}
					</button>
				}
			</form>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
