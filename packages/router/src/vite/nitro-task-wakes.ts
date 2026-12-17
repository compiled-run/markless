import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'pathe';
import { analyzeModule } from '@markless/compiler';
import { cloudflareWakes } from './nitro-cloudflare-wakes.ts';
import { appTaskFiles, type PageServerHandlersState } from './nitro-page-server-handlers.ts';

/** The export a task file writes to say when it next has work. */
export const NEXT_RUN_EXPORT = 'nextRun';

export type WakesNitro = {
	readonly options: {
		readonly preset?: string;
		readonly dev?: boolean;
		readonly rootDir?: string;
		readonly buildDir?: string;
		entry?: string;
		plugins: string[];
		readonly tasks?: Readonly<Record<string, { readonly handler?: string }>>;
	};
};

/** The waking tasks, by Nitro task name, with the file each one's run and `nextRun` come from. */
export type WakingTaskFiles = ReadonlyMap<string, string>;

/** How a deploy target wakes the app at a time: what it writes into the build, and the module a write reports to. */
export type WakesTarget = {
	readonly afterWrite: string;
	readonly install: (nitro: WakesNitro, dir: string, tasks: WakingTaskFiles) => Promise<void>;
};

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

/** The task list a target's generated module imports: each task's file, as the page server built it. */
export function wakingTasksSource(tasks: WakingTaskFiles): string {
	return `{ ${[...tasks]
		.map(([name, file]) => `${JSON.stringify(name)}: () => import(${JSON.stringify(file)})`)
		.join(', ')} }`;
}

// A server process that stays up between requests keeps one timer of its own, as Nitro's own schedule does there.
const LONG_LIVED_PRESETS = /^(?:node(?:-server|-cluster|-middleware)?|bun|deno-server)$/;

const processWakes: WakesTarget = {
	afterWrite: '@markless/router/vite/runtime/process-wakes',
	async install(nitro, dir, tasks) {
		const plugin = join(dir, 'task-wakes-plugin.mjs');
		await writeFile(
			plugin,
			`import { runTask } from "nitro/task";
import { startProcessWakes } from "@markless/router/vite/runtime/process-wakes";
export default function marklessTaskWakes(nitroApp) {
	startProcessWakes(${wakingTasksSource(tasks)}, (name) => runTask(name), nitroApp);
}
`,
		);
		nitro.options.plugins.push(plugin);
	},
};

function wakesTarget(nitro: WakesNitro): WakesTarget | undefined {
	const { dev, preset = '' } = nitro.options;
	if (dev || LONG_LIVED_PRESETS.test(preset)) return processWakes;
	return cloudflareWakes(preset);
}

export function noWakesMessage(preset: string, tasks: WakingTaskFiles): string {
	return `Markless Router: ${[...tasks.values()].join(', ')} export${tasks.size === 1 ? 's' : ''} ${NEXT_RUN_EXPORT}, and the ${preset} target has no way to wake the app at a time. Build for a long-lived server (node, bun, deno-server) or cloudflare-durable.`;
}

/** Arms each task that exports `nextRun` with the deploy target's own timer; an app with none gets nothing. */
export function taskWakesModule(state: PageServerHandlersState) {
	return {
		name: 'markless-router:task-wakes',
		async setup(nitro: WakesNitro) {
			state.wakes = undefined;
			const tasks = await wakingTaskFiles(nitro);
			if (tasks.size === 0) return;
			const target = wakesTarget(nitro);
			if (!target) throw new Error(noWakesMessage(nitro.options.preset ?? 'unknown', tasks));
			const dir = join(nitro.options.buildDir ?? '.nitro', 'markless-router');
			await mkdir(dir, { recursive: true });
			await target.install(nitro, dir, tasks);
			state.wakes = { files: new Set(tasks.values()), afterWrite: target.afterWrite };
		},
	};
}
