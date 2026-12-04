import { computed } from '@markless/core';
import { late } from '../src/slow.ts';

export default function Late() @{
	const data = computed(async () => late());

	<main data-page="late">
		<h1>late</h1>
		@try {
			<p data-answer>{data.text}</p>
		} @pending {
			<p data-pending>pending</p>
		}
	</main>
}
