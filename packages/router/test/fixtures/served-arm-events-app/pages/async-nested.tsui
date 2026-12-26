import { computed, state } from '@markless/core';

export default function AsyncNested() @{
	const me = computed(async () => ({ name: 'Kody', imageKey: 'k' as string | null }));
	const notes = computed(async () => ({ count: 2 }));
	let presses = state(0);
	<main>
		@try {
			<div>
				<p>{me.name}</p>
				@try {
					@if (notes.count > 0) {
						@if (me.imageKey) {
							<button type="button" data-press onClick={() => presses++}>Delete</button>
						}
					}
				} @pending {
					<p>Loading notes</p>
				}
				<span data-presses>{presses}</span>
			</div>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
