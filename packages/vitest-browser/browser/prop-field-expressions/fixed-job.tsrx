import { state } from '@markless/core';
import JobCard from './job-card.tsrx';
import type { Job } from './job.ts';

const fixed: Job = { id: 7, title: 'seventh', state: 'open', createdAt: 70, tags: ['t'] };

export default function FixedJob() @{
	let open = state(true);

	<section>
		<button data-toggle onClick={() => (open = !open)}>Toggle</button>
		<JobCard job={fixed} open={open} />
		<JobCard job={{ id: 8, title: 'eighth', state: 'draft', createdAt: 80, tags: ['t'] }} open={open} />
	</section>
}
