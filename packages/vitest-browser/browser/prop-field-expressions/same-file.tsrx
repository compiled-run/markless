import { state } from '@markless/core';
import { format, hrefFor, type Job } from './job.ts';
import StateBadge from './state-badge.tsrx';

function Card({ job, open }: { readonly job: Job; readonly open: boolean }) @{
	<article>
		<a data-link title={String(job.id)} href={hrefFor('/jobs/[id]', { id: String(job.id) })}>{job.title}</a>
		<span data-hash data-label={`#${job.id}`}>{job.title}</span>
		<StateBadge value={job.state} />
		<span data-upper><StateBadge value={job.state.toUpperCase()} /></span>
		<em data-joined>{job.title} on {format(job.createdAt)}</em>
		<time data-when>{format(job.createdAt)}</time>
		<ul>
			@for (const tag of job.tags; key tag) {
				<li data-tag title={`${job.id}-${tag}`}>{tag}</li>
			}
		</ul>
		@if (open) {
			<p data-inner title={String(job.id)}>{format(job.createdAt)}</p>
		}
	</article>
}

export default function SameFile() @{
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
		<Card job={job} open={open} />
	</section>
}
