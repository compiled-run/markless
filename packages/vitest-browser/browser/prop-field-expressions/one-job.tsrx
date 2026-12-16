import { state } from '@markless/core';
import JobCard from './job-card.tsrx';
import type { Job } from './job.ts';

export default function OneJob() @{
	let job = state<Job>({ id: 1, title: 'first', state: 'open', createdAt: 10, tags: ['t'] });
	let open = state(true);

	<section>
		<button data-replace onClick={() => (job = { id: 2, title: 'second', state: 'closed', createdAt: 20, tags: ['t'] })}>Replace</button>
		<button data-field onClick={() => {
			job.id = 3;
			job.state = 'paused';
			job.createdAt = 30;
		}}>Field</button>
		<button data-toggle onClick={() => (open = !open)}>Toggle</button>
		<JobCard job={job} open={open} />
	</section>
}
