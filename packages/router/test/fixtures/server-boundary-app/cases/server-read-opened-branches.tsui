import { computed, state } from '@markless/core';
import { askedTimes } from '../server/asks.ts';

export default function OpenedBranches() @{
	let open = state(false);
	const total = computed(async () => askedTimes());

	<main>
		<button type="button" onClick={() => open = !open}>{'Open'}</button>
		@if (open) {
			@try {
				<p>{total}</p>
			} @pending {
				<p>Loading</p>
			}
		}
		<Panel />
		<Tabs />
	</main>
}

function Panel() @{
	let shown = state(false);
	const inPanel = computed(async () => askedTimes());

	<section>
		<button type="button" onClick={() => shown = true}>{'Show'}</button>
		@if (shown) {
			@try {
				<p>{inPanel}</p>
			} @pending {
				<p>Loading</p>
			}
		}
	</section>
}

function Tabs() @{
	let tab = state('summary');

	<section>
		<button type="button" onClick={() => tab = 'totals'}>{'Totals'}</button>
		@switch (tab) {
			@case 'totals': {
				<Totals />
			}
			@default: {
				<p>Summary</p>
			}
		}
	</section>
}

function Totals() @{
	const inTab = computed(async () => askedTimes());

	@try {
		<p>{inTab}</p>
	} @pending {
		<p>Loading</p>
	}
}
