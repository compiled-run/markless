import { computed, state } from '@markless/core';

export default function Owner() @{
	let signedIn = state(true);
	const data = computed(async () => ({ id: 'kody' }));
	const me = computed(async () => (signedIn ? { id: 'kody' } : null));
	const base = 'block rounded-l-full';
	const linkClass = `${base} py-2`;

	<main>
		<button type="button" data-toggle onClick={() => (signedIn = !signedIn)}>toggle</button>
		@try {
			<ul>
				@if (me && me.id === data.id) {
					<li>
						<a data-new href="/items/x" class={linkClass} title={base}>New</a>
					</li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
