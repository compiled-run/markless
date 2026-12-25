import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import CouldNotLoad from '../src/could-not-load.tsrx';
import Row from '../src/row.tsrx';

export default function JobsPage({ url }: PageProps) @{
	const list = computed(async () => {
		if (import.meta.env.SSR) throw new Error('down');
		return { jobs: ['Leak under the sinks', 'Lights flicker'] };
	});

	<main>
		<h1>All jobs</h1>
		@try {
			<ul>
				@for (const job of list.jobs; key job) {
					<Row title={job} />;
				}
			</ul>;
		} @catch (error, reset) {
			<CouldNotLoad thing="the jobs" onRetry={reset} />;
		}
	</main>
}
