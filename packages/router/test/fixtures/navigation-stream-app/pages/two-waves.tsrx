import { computed } from '@markless/core';
import { late, slow } from '../src/slow.ts';

export default function TwoWaves() @{
	const first = computed(async () => slow('first wave'));
	const second = computed(async () => late());

	<main data-page="two-waves">
		<a data-leave href="/quick">to the quick page</a>
		@try {
			<p data-first>{first.text}</p>
		} @pending {
			<p data-pending>pending</p>
		}
		@try {
			<p data-second>{second.text}</p>
		} @pending {
			<p data-pending-second>pending</p>
		}
	</main>
}
