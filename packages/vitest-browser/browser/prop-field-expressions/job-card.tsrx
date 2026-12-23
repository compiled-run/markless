import { format, hrefFor, type Job } from './job.ts';
import StateBadge from './state-badge.tsrx';

export default function JobCard({ job, open }: { readonly job: Job; readonly open: boolean }) @{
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
