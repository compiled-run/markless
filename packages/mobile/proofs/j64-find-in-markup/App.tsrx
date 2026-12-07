import { state } from '@markless/core';

type Project = { readonly id: string; readonly title: string };

function projectTitle(projects: readonly Project[], id: string): string {
	return projects.find((project) => project.id === id)?.title ?? id;
}

export default function App() @{
	let projects = state<Project[]>([
		{ id: 'p1', title: 'Docs' },
		{ id: 'p2', title: 'Site' },
	]);
	let picked = state('p2');
	<main>
		<h1>Breadcrumb</h1>
		<p>Projects / {projectTitle(projects, picked)}</p>
		<button onClick={() => (picked = 'p3')}>Open p3</button>
		<button
			onClick={() => {
				projects = [...projects, { id: 'p3', title: 'Blog' }];
			}}
		>
			Add Blog
		</button>
	</main>
}
