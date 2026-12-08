import { state } from '@markless/core';

type Task = { readonly id: string; readonly title: string; readonly done: boolean };
type Project = { readonly id: string; readonly name: string; readonly tasks: ReadonlyArray<Task> };

export default function Projects() @{
	let projects = state<ReadonlyArray<Project>>([
		{
			id: 'home',
			name: 'Home',
			tasks: [
				{ id: 'h1', title: 'Fix the gate', done: false },
				{ id: 'h2', title: 'Paint the long hallway wall before the guests arrive on Saturday', done: true },
			],
		},
		{ id: 'garden', name: 'Garden', tasks: [{ id: 'g1', title: 'Plant tomatoes', done: false }] },
	]);
	<main class="page">
		<style>
			.page {
				padding: 24px;
				background: #f8f9fa;
			}
			.heading {
				font-size: 26px;
				font-weight: 700;
				color: #212529;
			}
			.projects {
				margin-top: 16px;
			}
			.project {
				margin-top: 12px;
				padding: 12px;
				border-radius: 12px;
				background: #e9ecef;
			}
			.name {
				margin: 0 0 8px;
				font-size: 13px;
				font-weight: 600;
				letter-spacing: 1px;
				color: #495057;
			}
			.tasks {
				display: flex;
				flex-direction: column;
				gap: 6px;
				margin: 0;
				padding: 0;
				list-style: none;
			}
			.task {
				padding: 10px 14px;
				border: 1px solid #ced4da;
				border-radius: 8px;
				background: #ffffff;
				font-size: 17px;
				color: #212529;
			}
			.task.done {
				border-color: #2a9d8f;
				background: #e6f4f1;
				color: #2a9d8f;
			}
			.action {
				display: block;
				width: 100%;
				margin-top: 12px;
				padding: 10px 16px;
				border: 2px solid #264653;
				border-radius: 10px;
				background: #ffffff;
				color: #264653;
				font-family: inherit;
				font-size: 17px;
				text-align: left;
			}
			.footer {
				margin-top: 24px;
				padding-top: 12px;
				border-top: 1px solid #adb5bd;
				color: #495057;
				font-size: 15px;
			}
		</style>
		<title>Projects</title>
		<h1 class="heading">Projects</h1>
		<div class="projects">
			@for (const project of projects; key project.id) {
				<section class="project">
					<p class="name">{project.name}</p>
					<ul class="tasks">
						@for (const task of project.tasks; key task.id) {
							<li class={task.done ? 'task done' : 'task'}>{task.title}</li>
						}
					</ul>
				</section>
			}
		</div>
		<button
			class="action"
			onClick={() =>
				(projects = projects.map((project) =>
					project.id === 'garden'
						? { ...project, tasks: [...project.tasks, { id: `g${project.tasks.length + 1}`, title: 'Water the beds', done: true }] }
						: project,
				))
			}
		>
			Add task
		</button>
		<button
			class="action"
			onClick={() =>
				(projects = [...projects, { id: 'kitchen', name: 'Kitchen', tasks: [{ id: 'k1', title: 'Buy flour', done: false }] }])
			}
		>
			Add project
		</button>
		<footer class="footer">End of projects</footer>
	</main>
}
