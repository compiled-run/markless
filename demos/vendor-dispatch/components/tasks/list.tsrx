import { element } from '@markless/core';
import type { Task as QueuedTask } from '../../lib/tasks/tasks.ts';
import Task from './task.tsrx';

type TaskListProps = {
	readonly title: string;
	readonly tasks: readonly QueuedTask[];
	readonly checkedAt: Date;
};

export default function TaskList({ title, tasks, checkedAt }: TaskListProps) @{
	const heading = element<HTMLHeadingElement>();

	<section class="tasks" aria-labelledby={heading}>
		<style>
			.tasks ul {
				margin: 0 0 24px;
				padding: 0;
				list-style: none;
			}
		</style>

		<h2 el={heading}>{title}</h2>
		<ul>
			@for (const task of tasks; key task.id) {
				<Task
					id={task.id}
					type={task.type}
					payload={task.payload}
					status={task.status}
					runAt={task.runAt}
					attempts={task.attempts}
					lastError={task.lastError}
					checkedAt={checkedAt}
				/>
			} @empty {
				<li>None.</li>
			}
		</ul>
	</section>
}
