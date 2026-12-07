import { state } from '@markless/core';
import { feed } from '../lib/watch-feed.ts';

export default function App() @{
	let open = state(true);
	let started = state(0);
	let stopped = state(0);
	let label = state('none');
	let watching = state(0);
	<main>
		<h1>Attach script</h1>
		<button onClick={() => (open = !open)}>Toggle panel</button>
		@if (open) {
			<p
				data-name="panel"
				onIdle={() => {}}
				attach={(element) => {
					const stop = feed.watch(element.getAttribute('data-name') ?? 'none', (name) => {
						started += 1;
						label = name;
					});
					watching = feed.watching;
					return () => {
						stop();
						stopped += 1;
						watching = feed.watching;
					};
				}}
			>
				Panel shown
			</p>
		}
		<p>Started {started}, stopped {stopped}</p>
		<p>Label: {label}</p>
		<p>Watching {watching}</p>
	</main>
}
