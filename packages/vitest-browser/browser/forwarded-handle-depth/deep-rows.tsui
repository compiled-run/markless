import { element, state } from '@markless/core';

type Job = { readonly id: string; readonly title: string };

function JobLink({ links, job }: { links: HTMLAnchorElement[]; job: Job }) @{
	<a href={`#${job.id}`} data-fhd-link={job.id} el={links}>{job.title}</a>
}

function JobRows({ links, jobs }: { links: HTMLAnchorElement[]; jobs: Job[] }) @{
	<ul>
		@for (const job of jobs; key job.id) {
			<li><JobLink links={links} job={job} /></li>
		}
	</ul>
}

function JobGroup({ links, jobs }: { links: HTMLAnchorElement[]; jobs: Job[] }) @{
	<section aria-label="Jobs"><JobRows links={links} jobs={jobs} /></section>
}

export default function DeepRowsPage() @{
	let jobs = state<Job[]>([
		{ id: 'j1', title: 'Boiler' },
		{ id: 'j2', title: 'Roof' },
	]);
	let seen = state('');
	const links = element<HTMLAnchorElement[]>();

	<main data-fhd-rows data-seen={seen}>
		<button
			type="button"
			data-fhd-add
			onClick={() => (jobs = [...jobs, { id: 'j3', title: 'Gutter' }])}
		>Add</button>
		<button
			type="button"
			data-fhd-last
			onClick={() => {
				const last = links[links.length - 1];
				last?.focus();
				seen = links.map((link) => link.dataset.fhdLink).join('|');
			}}
		>Last</button>
		<JobGroup links={links} jobs={jobs} />
	</main>
}
