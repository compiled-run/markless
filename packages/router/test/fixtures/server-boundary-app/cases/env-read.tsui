import { computed, state } from '@markless/core';

export default function EnvRead() @{
	let shown = state(0);
	const key = computed(() => (shown > 0 ? process.env.VENDOR_API_KEY : 'hidden'));

	<main>
		<p data-key>{key}</p>
		<button type="button" onClick={() => shown++}>Show</button>
	</main>
}
