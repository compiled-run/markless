import { computed, state } from '@markless/core';
import { Link } from '@markless/router';

const names = ['alpha', 'beta', 'gamma'];

// Uses a click, an @if and an @for. It has no form, no field and no async value, so none of their code may load.
export default function Plain() @{
	let open = state(false);
	let shortest = state(0);
	const shown = computed(() => names.filter((name) => name.length > shortest));

	<main>
		<Link href="/form">Form</Link>
		<button aria-expanded={open ? 'true' : 'false'} onClick={() => (open = !open)}>Names</button>
		@if (open) {
			<ul>
				@for (const name of shown; key name) {
					<li><button onClick={() => (shortest = name.length)}>{name}</button></li>
				}
			</ul>
		}
	</main>
}
