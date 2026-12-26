import { state } from '@markless/core';
export default function Card({ job }: { readonly job: { id: number; name: string; tags: string[] } }) @{
	let count = state(0);
	<article>
		<button data-count onClick={() => (count += 1)}>{count}</button>
		<b>{job.id}</b>
		<ul>
			@for (const tag of job.tags; key tag) {
				<li title={`${job.id}-${tag}`}>{tag}</li>
			}
		</ul>
	</article>
}
