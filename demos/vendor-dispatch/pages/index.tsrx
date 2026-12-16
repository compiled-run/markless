import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';
import JobFilters from '../components/jobs/filters.tsrx';
import JobListItem from '../components/jobs/job.tsrx';
import JobPager from '../components/jobs/pager.tsrx';
import LoadProblem from '../components/load-problem.tsrx';
import StaleNotice from '../components/stale-notice.tsrx';
import { isCheckOut } from '../lib/checks-out.ts';
import {
	chosenFilter,
	isFiltered,
	listQuery,
	newestAddress,
	olderAddress,
} from '../lib/jobs/filters.ts';
import { loadFilterOptions } from '../lib/jobs/load-filter-options.ts';
import { loadJobs } from '../lib/jobs/load.ts';

export default function Jobs({ url }: PageProps) @{
	let polls = state(0);
	let now = state(Date.now());

	const options = computed(async () => await loadFilterOptions());
	const list = computed(async ({ signal }) => {
		polls;
		const page = await loadJobs(listQuery(url), signal);
		return {
			...page,
			filtered: isFiltered(url),
			olderAddress: olderAddress(url, page.nextBefore),
			newestAddress: newestAddress(url),
		};
	});

	<main
		class="page"
		attach={() => {
			const timer = setInterval(() => {
				now = Date.now();
				if (document.hidden || isCheckOut('jobs')) return;
				polls++;
			}, 3000);
			return () => clearInterval(timer);
		}}
		onIdle={() => {}}
	>
		<style>
			.list {
				margin: 0;
				padding: 0;
				list-style: none;
			}
			.empty {
				padding: 24px 0;
				color: #555;
			}
			.placeholder {
				height: 20px;
				margin: 14px 0;
				border-radius: 4px;
				background: #eee;
			}
		</style>
		<h1>Jobs</h1>
		@try {
			<JobFilters
				options={options}
				state={chosenFilter(url, 'state')}
				trade={chosenFilter(url, 'trade')}
				siteId={chosenFilter(url, 'siteId')}
			/>
		} @pending {
			<p>Loading filters</p>
		} @catch (error, reset) {
			<LoadProblem what="the filters" retry={reset} />
		}
		@try {
			<section aria-label="Job list">
				<StaleNotice loadedAt={list.loadedAt} now={now} />
				<ul class="list" aria-label="Jobs, newest first">
					@for (const job of list.jobs; key job.id) {
						<JobListItem
							id={job.id}
							title={job.title}
							siteName={job.siteName}
							trade={job.trade}
							state={job.state}
						/>
					} @empty {
						<li class="empty">{emptyMessage(list.filtered)}</li>
					}
				</ul>
				<JobPager olderAddress={list.olderAddress} newestAddress={list.newestAddress} />
			</section>
		} @pending {
			<ul class="list" aria-label="Loading jobs">
				@for (const slot of [1, 2, 3, 4]; key slot) {
					<li class="placeholder"></li>
				}
			</ul>
		} @catch (error, reset) {
			<LoadProblem what="the jobs" retry={reset} />
		}
	</main>
}

function emptyMessage(filtered: boolean): string {
	if (filtered) return 'No jobs match these filters.';
	return 'No jobs yet.';
}
