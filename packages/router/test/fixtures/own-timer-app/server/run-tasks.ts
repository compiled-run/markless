export const runTasksPath = '/api/tasks/run';

// The timer and the route run in one process (one isolate on Workers), so a value made here never leaves it.
const SECRET = Symbol.for('own-timer-app/run-tasks-secret');

export function runTasksSecret(): string {
	const scope = globalThis as { [SECRET]?: string };
	return (scope[SECRET] ??= crypto.randomUUID());
}

/** Calls the route that runs the tasks whose time has come, through the app itself, and returns when the next one is. */
export async function runTasks(
	fetchApp: (request: Request) => Response | Promise<Response>,
): Promise<number | null> {
	const response = await fetchApp(
		new Request(new URL(runTasksPath, 'http://localhost'), {
			method: 'POST',
			headers: { authorization: `Bearer ${runTasksSecret()}` },
		}),
	);
	if (!response.ok) throw new Error(`${runTasksPath} answered ${response.status}`);
	return ((await response.json()) as { next: number | null }).next;
}
