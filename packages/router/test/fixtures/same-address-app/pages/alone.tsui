import { computed, state } from '@markless/core';
import { navigate } from '@markless/router';
import { saved, wait } from '../src/served.ts';

export default function Alone() @{
	const kept = saved();
	const note = computed(async () => {
		await wait(1);
		return 'a note';
	});
	let sent = state(0);

	<main data-page="alone">
		<p data-saved>{kept}</p>
		<p data-sent>{sent}</p>
		@try {
			<p>{note}</p>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" data-save onClick={async () => {
			sent++;
			await fetch('/api/save', { method: 'POST' });
		}}>Save</button>
		<button type="button" data-go onClick={() => navigate(location.pathname)}>Refresh</button>
	</main>
}
