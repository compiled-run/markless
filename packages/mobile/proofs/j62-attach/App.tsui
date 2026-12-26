import { state } from '@markless/core';

export default function App() @{
	let open = state(true);
	let started = state(0);
	let stopped = state(0);
	let label = state('none');
	<main>
		<h1>Attach</h1>
		<button onClick={() => (open = !open)}>Toggle panel</button>
		@if (open) {
			<p
				data-name="panel"
				onIdle={() => {}}
				attach={(element) => {
					started += 1;
					label = element.getAttribute('data-name') ?? 'none';
					return () => {
						stopped += 1;
					};
				}}
			>
				Panel shown
			</p>
		}
		<p>Started {started}, stopped {stopped}</p>
		<p>Label: {label}</p>
	</main>
}
