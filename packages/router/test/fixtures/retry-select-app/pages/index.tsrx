import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';
import { select } from '@markless/ui';
import CouldNotLoad from '../src/could-not-load.tsrx';

export default function JobsPage({ url }: PageProps) @{
	let picked = state('');
	const list = computed(async () => {
		if (import.meta.env.SSR && url.search === '?fail') throw new Error('down');
		return { jobs: ['Leak under the sinks', 'Lights flicker'] };
	});

	<main>
		<h1>All jobs</h1>
		<select.root name="sort" value="newest">
			<select.label>Sort</select.label>
			<select.trigger>Newest</select.trigger>
			<select.content>
				<select.item value="newest">Newest</select.item>
				<select.item value="oldest">Oldest</select.item>
			</select.content>
		</select.root>
		@try {
			<section>
				<select.root name="state" value={picked} onChange={(next) => (picked = next)}>
					<select.label>State</select.label>
					<select.trigger>Pick a state</select.trigger>
					<select.content>
						<select.item value="">Any</select.item>
						<select.item value="new">New</select.item>
					</select.content>
				</select.root>
				<output>Picked {picked}</output>
				<ul>
					@for (const job of list.jobs; key job) {
						<li>{job}</li>
					}
				</ul>
			</section>;
		} @catch (error, reset) {
			<CouldNotLoad thing="the jobs" onRetry={reset} />;
		}
	</main>
}
