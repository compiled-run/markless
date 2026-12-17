import { writeFile } from 'node:fs/promises';
import { join } from 'pathe';
import { wakingTasksSource, type WakesTarget } from './nitro-task-wakes.ts';

const RUNTIME = '@markless/router/vite/runtime/cloudflare-wakes';

// Nitro's cloudflare-durable entry exports one Durable Object class; its alarm is the wake.
const cloudflareDurable: WakesTarget = {
	async install(nitro, dir, tasks) {
		const inner = nitro.options.entry;
		if (!inner)
			throw new Error(
				'Markless Router: the cloudflare-durable build has no Worker entry to add task wakes to.',
			);
		const entry = join(dir, 'cloudflare-wakes-entry.mjs');
		await writeFile(
			entry,
			`import worker, { $DurableObject as NitroObject } from ${JSON.stringify(inner)};
import { env, waitUntil } from "cloudflare:workers";
import { runTask } from "nitro/task";
import { wakeOnChanges, wakingObject, wakeOnIsolateStart } from ${JSON.stringify(RUNTIME)};
export * from ${JSON.stringify(inner)};
export const $DurableObject = wakingObject(NitroObject, ${wakingTasksSource(tasks)}, (name) => runTask(name));
wakeOnChanges({ env, waitUntil });
export default {
	...worker,
	fetch(request, env, context) {
		wakeOnIsolateStart(env, context);
		return worker.fetch(request, env, context);
	},
};
`,
		);
		nitro.options.entry = entry;
	},
};

/** The Cloudflare target that provides wakes, or none: a Worker without a Durable Object has no alarm to wake by. */
export function cloudflareWakes(preset: string): WakesTarget | undefined {
	return preset === 'cloudflare-durable' ? cloudflareDurable : undefined;
}
