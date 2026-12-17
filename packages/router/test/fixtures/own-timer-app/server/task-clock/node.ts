import type { NitroApp } from 'nitro/types';
import { runTasks } from '../run-tasks.ts';
import { startTimer } from '../timer.ts';

let timer: ReturnType<typeof startTimer> | undefined;

// The server keeps one timer; tasks missed while it was stopped run as it starts.
export function startTaskClock(app: NitroApp): void {
	if (timer) return;
	timer = startTimer(() => runTasks((request) => app.fetch(request)));
	app.hooks.hook('close', () => timer?.stop());
}

export function tasksMayHaveChanged(): void {
	void timer?.check();
}
