import { computed, shared, state } from '@markless/core';

const load = async () => ['a', 'b', 'c'];

export const orders = shared(() => {
	let dropped = state('b');
	const rows = computed(async () => await load());
	const kept = computed(() => rows.filter((row) => row !== dropped));
	const summary = computed(() => `${kept.length} of ${rows.length}`);
	return { rows, kept, summary, drop(row: string) { dropped = row; } };
});

export function Plain() @{
	<p data-plain>plain</p>
}

export function Kept() @{
	const list = orders();
	<section>
		@try {
			<ul data-kept>
				@for (const row of list.kept; key row) {
					<li>{row}</li>
				}
			</ul>
		} @pending {
			<p>wait</p>
		}
	</section>
}
