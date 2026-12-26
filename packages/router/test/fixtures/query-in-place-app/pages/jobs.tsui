import { computed, state } from '@markless/core';
import { Link, type PageProps } from '@markless/router';

const JOBS = [
	{ id: 'j1', title: 'Fix sink', trade: 'plumbing' },
	{ id: 'j2', title: 'Rewire hall', trade: 'electric' },
	{ id: 'j3', title: 'Clear drain', trade: 'plumbing' },
	{ id: 'j4', title: 'Swap breaker', trade: 'electric' },
];

export default function Jobs({ url }: PageProps) @{
	let presses = state(0);
	const trade = computed(() => url.searchParams.get('trade') ?? 'all');
	const shown = computed(() => JOBS.filter((job) => trade === 'all' || job.trade === trade));

	<main>
		<button type="button" data-presses onClick={() => presses++}>{`pressed ${presses}`}</button>
		<nav>
			<Link href="/jobs">All</Link>
			<Link href="/jobs?trade=plumbing">Plumbing</Link>
			<Link href="/jobs?trade=electric">Electric</Link>
		</nav>
		<form method="get" action="/jobs" data-filters>
			<select name="trade" data-choose>
				<option value="plumbing">Plumbing</option>
				<option value="electric">Electric</option>
			</select>
			<button type="submit" data-show>Show</button>
		</form>
		<p data-trade>{trade}</p>
		<ul data-list>
			@for (const job of shown; key job.id) {
				<li>{job.title}</li>
			}
		</ul>
		<div style="height: 3000px" />
		<Link href="/jobs?trade=electric" data-low>Electric, far down</Link>
	</main>
}
