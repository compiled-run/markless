import { followingChanges, heard, writeRunning } from '../../changes.ts';
import { newRecording, recordInto } from '../../data-names.ts';
import { writeNames, writeReport, type FileDataFacts } from './request-handler.ts';

type NitroTask = { readonly run: (event: never) => unknown };

/** A tasks/ file's default export, as the task Nitro runs: one that finishes without throwing changed the app's data. */
export function taskHandler<Task extends NitroTask>(task: Task, data?: FileDataFacts): Task {
	const names = writeNames(data);
	return {
		...task,
		async run(event: never) {
			const ended = writeRunning();
			try {
				const recording = names && followingChanges() ? newRecording() : undefined;
				const result = await (recording ? recordInto(recording, () => task.run(event)) : task.run(event));
				heard(await writeReport(data, recording));
				return result;
			} finally {
				ended();
			}
		},
	};
}
