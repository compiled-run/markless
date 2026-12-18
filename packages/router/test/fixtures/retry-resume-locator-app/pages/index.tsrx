import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import CouldNotLoad from '../src/could-not-load.tsrx';
import Filters from '../src/filters.tsrx';
import Placeholder from '../src/placeholder.tsrx';
import Row from '../src/row.tsrx';

export default function JobsPage({ url }: PageProps) @{
	const options = computed(async () => ['roofing', 'glazing']);
	const query = computed(() => url.search);
	const list = computed(async () => {
		if (import.meta.env.SSR) throw new Error('down');
		return { query: url.search, jobs: ['Leak under the sinks', 'Lights flicker'] };
	});

	<div class="shell">
		<main>
			<h1>All jobs</h1>
			<div>
				<p>Every job.</p>
				@try {
					<>
						<Filters options={options} chosen={url.searchParams.get('trade') ?? 'any'} />
						<section aria-label="Job list" data-stale={list.query !== query ? 'true' : undefined}>
							<div hidden={list.jobs.length !== 0}><p>No jobs yet.</p></div>
							<ul hidden={list.jobs.length === 0}>
								@for (const job of list.jobs; key job) {
									<Row title={job} href={`/?open=${job}`} />
								}
							</ul>
						</section>
					</>;
				} @pending {
					<>
						<Placeholder label="Loading the filters" />
						<Placeholder label="Loading jobs" />
					</>;
				} @catch (error, reset) {
					<CouldNotLoad thing="the jobs" onRetry={reset} />;
				}
			</div>
		</main>
	</div>
}
