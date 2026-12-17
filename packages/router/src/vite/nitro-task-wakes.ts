import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'pathe';
import { analyzeModule } from '@markless/compiler';
import { COORDINATORS_ID, type CoordinatorsState } from './coordinators.ts';
import { appTaskFiles, type PageServerHandlersState } from './nitro-page-server-handlers.ts';

/** The export a task file writes to say when it next has work. */
export const NEXT_RUN_EXPORT = 'nextRun';

/** The coordinator that holds the app's one task-wakes alarm. */
export const TASK_WAKES_COORDINATOR = 'task-wakes';

export type WakesNitro = {
	readonly options: {
		readonly rootDir?: string;
		readonly buildDir?: string;
		plugins: string[];
		readonly tasks?: Readonly<Record<string, { readonly handler?: string }>>;
	};
};

/** The waking tasks, by Nitro task name, with the file each one's run and `nextRun` come from. */
export type WakingTaskFiles = ReadonlyMap<string, string>;

/** A task file that exports `nextRun`, read from the module's own export facts. */
export async function wakingTaskFiles(nitro: WakesNitro): Promise<WakingTaskFiles> {
	const files = new Set(appTaskFiles(nitro as never));
	const waking = new Map<string, string>();
	for (const [name, task] of Object.entries(nitro.options.tasks ?? {})) {
		const file = task.handler;
		if (!file || !files.has(file)) continue;
		const module = analyzeModule(await readFile(file, 'utf8'), { path: file });
		if (module.exports.some((entry) => entry.name === NEXT_RUN_EXPORT)) waking.set(name, file);
	}
	return waking;
}

function wakingTasksSource(tasks: WakingTaskFiles): string {
	return `{ ${[...tasks]
		.map(([name, file]) => `${JSON.stringify(name)}: () => import(${JSON.stringify(file)})`)
		.join(', ')} }`;
}

/**
 * Each task that exports `nextRun` is woken at that time by the app's task-wakes coordinator, whose alarm the deploy
 * target keeps (a timer in a one-process server, a Durable Object alarm on a Worker). An app with none gets nothing.
 */
export function taskWakesModule(
	state: PageServerHandlersState,
	coordinators: CoordinatorsState,
) {
	return {
		name: 'markless-router:task-wakes',
		async setup(nitro: WakesNitro) {
			state.wakes = undefined;
			const tasks = await wakingTaskFiles(nitro);
			if (tasks.size === 0) return;
			const dir = join(nitro.options.buildDir ?? '.nitro', 'markless-router');
			await mkdir(dir, { recursive: true });
			const module = join(dir, 'task-wakes-coordinator.mjs');
			await writeFile(
				module,
				`import { runTask } from "nitro/task";
import { taskWakesCoordinator } from "@markless/router/vite/runtime/task-wakes-coordinator";
export default taskWakesCoordinator(${wakingTasksSource(tasks)}, (name) => runTask(name));
`,
			);
			if (!coordinators.contributions.some((entry) => entry.name === TASK_WAKES_COORDINATOR))
				coordinators.contributions.push({ name: TASK_WAKES_COORDINATOR, module });
			const plugin = join(dir, 'task-wakes-plugin.mjs');
			await writeFile(
				plugin,
				`import { coordinator } from ${JSON.stringify(COORDINATORS_ID)};
import { wakeTasksOnChanges } from "@markless/router/vite/runtime/task-wakes-requests";
export default function marklessTaskWakes(nitroApp) {
	wakeTasksOnChanges(nitroApp, () => coordinator(${JSON.stringify(TASK_WAKES_COORDINATOR)}));
}
`,
			);
			nitro.options.plugins.push(plugin);
			state.wakes = { files: new Set(tasks.values()) };
		},
	};
}
