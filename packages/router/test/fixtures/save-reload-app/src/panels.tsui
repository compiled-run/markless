import { computed, state } from '@markless/core';
import { loadCount, loadTasks, toggleTask } from './data.ts';

export function TaskList({ memberId }: { memberId: number }) @{
	let hidden = state<number[]>([]);
	let saving = state<number[]>([]);
	const list = computed(async () => {
		const tasks = await loadTasks(memberId);
		return { tasks: tasks.filter((task) => !hidden.includes(task.id)) };
	});
	const toggle = async (id: number) => {
		saving = [...saving, id];
		try {
			await toggleTask(id);
		} finally {
			saving = saving.filter((each) => each !== id);
		}
	};
	const hideAndSave = async (id: number, save: number) => {
		hidden = [...hidden, id];
		await toggleTask(save);
	};

	<section data-tasks="">
		@try {
			<div>
				<p data-shown="">{`${list.tasks.length} shown, ${hidden.length} hidden`}</p>
				<ul>
					@for (const task of list.tasks; key task.id) {
						<li>
							<button data-task={task.id} aria-pressed={task.done ? 'true' : 'false'} onClick={() => toggle(task.id)}>{task.title}</button>
						</li>
					}
				</ul>
			</div>
		} @pending {
			<p>Loading tasks</p>
		} @catch (error) {
			<p data-tasks-failed="">{error.message}</p>
		}
		<button data-hide="" onClick={() => hideAndSave(3, 1)}>Hide the last and save</button>
	</section>
}

export function DoneCount({ memberId }: { memberId: number }) @{
	const count = computed(async () => loadCount(memberId));

	<section>
		@try {
			<output data-count="">{count.done}</output>
		} @pending {
			<p>Counting</p>
		}
	</section>
}
