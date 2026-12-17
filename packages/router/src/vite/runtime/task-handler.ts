import { heard } from '../../changes.ts';

type NitroTask = { readonly run: (event: never) => unknown };

/** A tasks/ file's default export, as the task Nitro runs: one that finishes without throwing changed the app's data. */
export function taskHandler<Task extends NitroTask>(task: Task): Task {
	return {
		...task,
		async run(event: never) {
			const result = await task.run(event);
			heard({});
			return result;
		},
	};
}
