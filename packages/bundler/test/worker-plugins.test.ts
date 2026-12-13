import type { Plugin, UserConfig } from 'vite';
import { expect, test } from 'vitest';
import { markless } from '../src/vite/index.ts';

// Vite keeps one worker plugin list, so the Markless plugins declare it once. Deciding calls inside worker bundles
// changed the bytes of worker bundles in builds that store nothing there (the website's compile worker), so worker
// bundles get only the Node-built-in guard until that pass leaves a worker it stores nothing for byte-identical.
test('one Markless plugin declares the worker plugins: the Node-built-in guard', async () => {
	const declared: string[][] = [];
	for (const plugin of markless()) {
		const hook = (plugin as Plugin).config;
		const handler = typeof hook === 'function' ? hook : hook?.handler;
		const config = (await handler?.call({} as never, {}, { command: 'build', mode: 'production' })) as UserConfig | null;
		const workerPlugins = config?.worker?.plugins;
		if (workerPlugins)
			declared.push(((await workerPlugins([] as never)) as Plugin[]).map((worker) => worker.name));
	}
	expect(declared).toEqual([['markless:browser-node-guard']]);
});
