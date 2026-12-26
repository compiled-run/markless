import { computed, state } from '@markless/core';

export default function InlineServerHalf() @{
	let jobs = state(1);
	const label = computed(async () => {
		if (import.meta.env.SSR) {
			return `inline-server-half-8d21:${jobs}`;
		}
		return `browser:${jobs}`;
	});

	<main>
		@try {
			<p data-label>{label}</p>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" onClick={() => jobs++}>More jobs</button>
	</main>
}
