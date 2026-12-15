import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';
import JobFilters from '../components/job-filters.tsrx';
import JobListItem from '../components/job-list-item.tsrx';
import { chosenFilter, chosenFilters } from '../lib/job-filters.ts';
import { loadFilterOptions } from '../lib/load-filter-options.ts';
import { loadJobs } from '../lib/load-jobs.ts';

export default function Jobs({ url }: PageProps) @{
	let polls = state(0);

	const options = computed(async () => await loadFilterOptions());
	const list = computed(async ({ signal }) => {
		polls;
		const filters = chosenFilters(url);
		const page = await loadJobs(filters, signal);
		return { jobs: page.jobs, filtered: filters !== '' };
	});

	<main
		class="jobs"
		attach={() => {
			const timer = setInterval(() => {
				if (!document.hidden) polls++;
			}, 3000);
			return () => clearInterval(timer);
		}}
		onIdle={() => {}}
	>
		<style>
			.jobs {
				max-width: 60rem;
				margin: 0 auto;
				padding: 24px;
			}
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
			.problem {
				color: #a01818;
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
		}
		@try {
			<ul class="list">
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
		} @pending {
			<ul class="list" aria-label="Loading jobs">
				@for (const slot of [1, 2, 3, 4]; key slot) {
					<li class="placeholder"></li>
				}
			</ul>
		} @catch (error, reset) {
			<div class="problem" role="alert">
				<p>Could not load the jobs: {error.message}</p>
				<button type="button" onClick={reset}>Try again</button>
			</div>
		}
	</main>
}

function emptyMessage(filtered: boolean): string {
	if (filtered) return 'No jobs match these filters.';
	return 'No jobs yet.';
}
