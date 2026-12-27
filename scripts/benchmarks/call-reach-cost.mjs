// Builds an app and asks the call reach of every export of every app module, the most any consumer could ask.
// usage: --build-scale <pages> --dir <empty dir>, or --root <app dir> (uses its vite.config.ts)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { createBuilder } from 'vite';
import { callReachOf, moduleCallReachOf } from '../../packages/bundler/src/hooks/call-reach.ts';
import { createModuleSources } from '../../packages/bundler/src/module-sources.ts';
import { runtimeHost } from '../../packages/bundler/src/runtime-host.ts';
import { markless } from '../../packages/core/src/vite.ts';
import { router } from '../../packages/router/src/vite/index.ts';
import { generateBuildScaleApp } from './build-scale/generate.mjs';

const { values } = parseArgs({
	options: {
		root: { type: 'string' },
		'build-scale': { type: 'string' },
		dir: { type: 'string' },
	},
});
const SCRIPT = /\.(?:[cm]?[jt]sx?|tsui)$/;
const measured = {};
const sources = createModuleSources(runtimeHost);
const costPlugin = {
	name: 'call-reach-cost',
	buildEnd: {
		order: 'post',
		async handler() {
			if (this.environment?.name !== 'client') return;
			const ids = [...this.getModuleIds()].filter(
				(id) => !id.startsWith('\0') && SCRIPT.test(id.replace(/[?#].*$/, '')),
			);
			const app = ids.filter((id) => !id.includes('/node_modules/'));
			let bytes = 0;
			const factsStart = performance.now();
			for (const id of ids) {
				const file = id.replace(/[?#].*$/, '');
				bytes += readFileSync(file, 'utf8').length;
				await moduleCallReachOf(this, sources, file);
			}
			const factsMs = performance.now() - factsStart;
			let exports = 0;
			let slowest = { ms: 0, at: '' };
			let modulesReachedMax = 0;
			const linkStart = performance.now();
			for (const id of app) {
				const file = id.replace(/[?#].*$/, '');
				for (const name of Object.keys(
					(await moduleCallReachOf(this, sources, file))?.exports ?? {},
				)) {
					const started = performance.now();
					const result = await callReachOf(this, sources, file, name);
					const ms = performance.now() - started;
					exports++;
					modulesReachedMax = Math.max(modulesReachedMax, result.modules.length);
					if (ms > slowest.ms)
						slowest = { ms: Math.round(ms), at: `${file.slice(-60)}#${name}` };
				}
			}
			Object.assign(measured, {
				clientScriptModules: ids.length,
				appModules: app.length,
				sourceMB: Math.round(bytes / 1e4) / 100,
				factsMsAllModules: Math.round(factsMs),
				exportsReached: exports,
				linkMsAllExports: Math.round(performance.now() - linkStart),
				slowestExport: slowest,
				modulesReachedMax,
			});
		},
	},
};

let root = values.root;
let plugins = [costPlugin];
let configFile;
if (values['build-scale']) {
	root = (await generateBuildScaleApp({ dir: values.dir, pages: Number(values['build-scale']) }))
		.dir;
	plugins = [markless(), router(), costPlugin];
	configFile = false;
} else configFile = join(root, 'vite.config.ts');
const started = performance.now();
const builder = await createBuilder({ root, configFile, logLevel: 'silent', plugins });
await builder.buildApp();
const total = performance.now() - started;
console.log(
	JSON.stringify({
		app: values['build-scale'] ? `build-scale ${values['build-scale']} pages` : root,
		buildMsIncludingMeasurement: Math.round(total),
		...measured,
	}),
);
