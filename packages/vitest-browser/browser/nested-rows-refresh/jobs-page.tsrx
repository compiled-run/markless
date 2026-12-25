import { state } from '@markless/core';
import { pressed } from './load.ts';

type Job = { readonly id: number; readonly title: string; readonly notes: string[]; readonly tags: string[] };

const seed: Job[] = [
	{ id: 1, title: 'Boiler', notes: ['a', 'b', 'c'], tags: ['x', 'y', 'z'] },
	{ id: 2, title: 'Roof', notes: ['d', 'e'], tags: ['v', 'w'] },
];

function noteLines(job: Job): string[] {
	return job.notes.map((note) => `${job.id}-${note}`);
}

export default function JobsPage() @{
	let jobs = state<Job[]>(seed);
	<main>
		<button id="same" onClick={() => { pressed(); jobs = jobs.map((job) => ({ ...job, notes: [...job.notes], tags: [...job.tags] })); }}>same</button>
		<button
			id="change"
			onClick={() => {
				pressed();
				jobs = jobs.map((job) =>
					job.id === 1 ? { ...job, notes: ['c', 'a', 'n'], tags: ['z', 'x', 'q'] } : { ...job, notes: [...job.notes], tags: [...job.tags] },
				);
			}}
		>
			change
		</button>
		<section>
			@for (const job of jobs; key job.id) {
				<article data-job={job.id}>
					<h2>{job.title}</h2>
					<ul class="notes">
						@for (const line of noteLines(job); key line) {
							<li data-key={line}>{line}</li>
						}
					</ul>
					<ul class="tags">
						@for (const tag of job.tags; key tag) {
							<li data-key={tag}>{tag}</li>
						}
					</ul>
				</article>
			}
		</section>
	</main>
}
