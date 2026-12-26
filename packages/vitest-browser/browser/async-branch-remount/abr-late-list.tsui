import { computed, state } from '@markless/core';

async function lookUp() {
	await new Promise((resolve) => setTimeout(resolve, 300));
	return 'found';
}

// The list beside the @try is registered first, with code of its own.
export default function LateList() @{
	let open = state(false);
	let names = state(['Pen', 'Ink']);
	const value = computed(async () => await lookUp());

	<section>
		<button type="button" data-open onClick={() => (open = !open)}>Open</button>
		@if (open) {
			<div>
				<ul>
					@for (const name of names; key name) {
						<li><button type="button" data-drop onClick={() => (names = names.filter((other) => other !== name))}>{name}</button></li>
					}
				</ul>
				@try {
					<p data-found>{value}</p>
				} @pending {
					<p data-found-wait>Wait</p>
				}
			</div>
		}
	</section>
}
