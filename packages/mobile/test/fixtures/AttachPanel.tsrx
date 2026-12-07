import { state } from '@markless/core';

export function AttachPanel() @{
	let open = state(true);
	let started = state(0);
	let stopped = state(0);
	let label = state('none');

	<section>
		<button onClick={() => (open = !open)}>Toggle</button>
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
				Panel
			</p>
		}
		<p>started {started} stopped {stopped} label {label}</p>
	</section>
}
