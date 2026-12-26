import { computed, state } from '@markless/core';
import { savedRows } from '../server/branches.ts';

export default function Cached() @{
	const rows = computed(async () => savedRows('rows'));
	let saved = state(0);

	<main>
		@try {
			<p data-rows>{rows}</p>
		} @pending {
			<p>Loading</p>
		} @catch (error) {
			<p data-failed>{(error as Error).message}</p>
		}
		<button type="button" data-save onClick={async () => {
			await fetch('/api/rows', { method: 'POST' });
			saved++;
		}}>{'Save'}</button>
		<span data-saved>{saved}</span>
	</main>
}
