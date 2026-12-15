import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';
import Tally from '../src/tally.tsrx';
import { listJobs } from '../src/jobs.ts';

export default function Jobs({ url }: PageProps) @{
	const chosen = url.searchParams.get('state') ?? '';
	const typed = url.searchParams.get('q') ?? '';
	const list = computed(async () => await listJobs(url));
	let opened = state(0);

	<main>
		<form method="get" action="/jobs" data-filters>
			<select name="state" data-state>
				<option value="" selected={chosen === ''}>Any</option>
				<option value="open" selected={chosen === 'open'}>Open</option>
				<option value="done" selected={chosen === 'done'}>Done</option>
			</select>
			<input name="q" value={typed} data-q />
			<button type="submit" data-show>Show jobs</button>
		</form>
		<form method="post" action="/jobs" data-other>
			<input name="q" value="Lift" />
			<button type="submit" formmethod="get" data-find>Find</button>
		</form>
		<p data-chosen>{`state ${chosen}`}</p>
		<button type="button" data-open onClick={() => opened++}>{`opened ${opened}`}</button>
		@try {
			<ul data-list>
				@for (const job of list; key job.id) {
					<li>{job.title}</li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
		<Tally />
	</main>
}
