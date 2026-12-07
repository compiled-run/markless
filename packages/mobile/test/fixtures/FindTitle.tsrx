import { state } from '@markless/core';

type Project = { readonly id: string; readonly title: string };

function firstLong(projects: readonly Project[]): string {
	return projects.find((project) => project.title.length > 4)?.title ?? 'none';
}

function projectTitle(projects: readonly Project[], id: string): string {
	return projects.find((project) => project.id === id)?.title ?? id;
}

export function FindTitle() @{
	let projects = state<Project[]>([{ id: 'p1', title: 'Docs' }, { id: 'p2', title: 'Site' }]);
	let picked = state('p2');

	<section>
		<p>Project: {projectTitle(projects, picked)}</p>
		<p>First long: {firstLong(projects)}</p>
		<button onClick={() => (picked = 'p3')}>Pick missing</button>
		<button onClick={() => { projects = [...projects, { id: 'p3', title: 'Blog posts' }]; }}>Add</button>
	</section>
}
