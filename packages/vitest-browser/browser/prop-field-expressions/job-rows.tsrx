import { state } from '@markless/core';
import JobCard from './job-card.tsrx';
import type { Job } from './job.ts';

export default function JobRows() @{
	let jobs = state<Job[]>([
		{ id: 1, title: 'first', state: 'open', createdAt: 10, tags: ['t'] },
		{ id: 5, title: 'fifth', state: 'open', createdAt: 50, tags: ['t'] },
	]);
	// With `jobs` the page's only state, a row field write does not reach the page: a separate defect.
	let open = state(true);

	<section>
		<button data-replace onClick={() => (jobs = jobs.map((job, index) => (index === 0 ? { id: 2, title: 'first', state: 'closed', createdAt: 20, tags: ['t'] } : job)))}>Replace</button>
		@for (const job of jobs; key job.title) {
			<div>
				<button data-field onClick={() => {
					job.id = 3;
					job.state = 'paused';
					job.createdAt = 30;
				}}>Field</button>
				<JobCard job={job} open={open} />
			</div>
		}
	</section>
}
