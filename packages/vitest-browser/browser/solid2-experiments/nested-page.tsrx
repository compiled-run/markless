import { computed } from '@markless/core';
import { later } from './later.ts';
import { SlowWidget } from './slow-widget.tsrx';

export function NestedPage() @{
	const summary = computed(async () => later('outer value', 40));

	<main>
		@try {
			<section>
				<p data-outer>{summary}</p>
				<SlowWidget />
			</section>
		} @pending {
			<p data-outer-pending>Loading the page</p>
		}
	</main>
}
