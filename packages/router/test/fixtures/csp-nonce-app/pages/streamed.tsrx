import { computed, state } from '@markless/core';
import { Link } from '@markless/router';
import { later } from '../lib/later.ts';

export default function Page() @{
	let presses = state(0);
	const report = computed(async () => later(300, 'report ready'));
	<main>
		<h1>Streamed</h1>
		<button type="button" data-press onClick={() => presses++}>{`pressed ${presses}`}</button>
		@try {
			<p data-report>{report.text}</p>
		} @pending {
			<p data-pending>Loading</p>
		} @catch {
			<p>failed</p>
		}
		<Link href="/" data-to-home>Home</Link>
	</main>
}
