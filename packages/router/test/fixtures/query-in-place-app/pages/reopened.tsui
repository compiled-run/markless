import { computed, state } from '@markless/core';
import { addVisit, loadVisits } from '../src/visits.ts';

function Panel() @{
	let shown = state(false);
	const inside = computed(async () => await loadVisits('reopened'));

	<section>
		<button type="button" data-panel onClick={() => (shown = !shown)}>Panel</button>
		@if (shown) {
			@try {
				<p data-inside>panel {inside}</p>
			} @pending {
				<p>Loading</p>
			}
		}
	</section>
}

function Total() @{
	const own = computed(async () => await loadVisits('reopened'));

	@try {
		<p data-own>own {own}</p>
	} @pending {
		<p>Loading</p>
	}
}

export default function Reopened() @{
	let open = state(true);
	let late = state(false);
	let tab = state('b');
	const visits = computed(async () => await loadVisits('reopened'));
	const second = computed(async () => await loadVisits('reopened'));
	const third = computed(async () => await loadVisits('reopened'));
	const doubled = computed(() => second * 2);

	<main>
		<button type="button" data-toggle onClick={() => (open = !open)}>Toggle</button>
		<button type="button" data-late onClick={() => (late = !late)}>Late</button>
		<button type="button" data-tab onClick={() => (tab = tab === 'a' ? 'b' : 'a')}>Tab</button>
		<button type="button" data-save onClick={() => addVisit('reopened')}>Save</button>
		@if (open) {
			@try {
				<p data-visits>starts {visits}</p>
			} @pending {
				<p data-loading>Loading</p>
			}
		}
		@if (late) {
			@try {
				<p>late {doubled}</p>
			} @pending {
				<p>Loading</p>
			}
		}
		@switch (tab) {
			@case 'a': {
				@try {
					<p>tab {third}</p>
				} @pending {
					<p>Loading</p>
				}
			}
			@default: {
				<Total />
			}
		}
		<Panel />
	</main>
}
