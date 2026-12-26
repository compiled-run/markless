import { computed, state } from '@markless/core';
import { pool } from '../server/pool.ts';

export default function Pool() @{
	let tries = state(0);
	const opened = computed(async () => (tries > 0 ? String(await pool.open()) : pool.url));

	<main>
		@try {
			<p data-pool>{opened}</p>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" onClick={() => tries++}>Connect</button>
	</main>
}
