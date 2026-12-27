import type { Plugin as RolldownPlugin } from 'rolldown';
import { ssrImportMetaKey } from 'vite/module-runner';

export const DEV_SERVER_MODULES_ID = 'virtual:markless-router/dev-server-modules';
const RESOLVED_DEV_SERVER_MODULES_ID = `\0${DEV_SERVER_MODULES_ID}`;

interface DevNitro {
	readonly options: { plugins: string[] };
}

/** Closes what a server module opened when a dev edit replaces it: runs its `import.meta.hot.dispose` before it runs again. */
export function devServerModulesModule() {
	return {
		name: 'markless-router:dev-server-modules',
		setup(nitro: DevNitro) {
			nitro.options.plugins.push(DEV_SERVER_MODULES_ID);
		},
	};
}

export function devServerModulesPlugin(): RolldownPlugin {
	return {
		name: 'markless-router:dev-server-modules',
		resolveId(source) {
			return source === DEV_SERVER_MODULES_ID ? RESOLVED_DEV_SERVER_MODULES_ID : null;
		},
		load(id) {
			return id === RESOLVED_DEV_SERVER_MODULES_ID ? devServerModulesSource : null;
		},
	};
}

// Nitro's dev worker drops an edited module's evaluation straight from Vite's module runner, which never runs its disposer.
export const devServerModulesSource = `// The mark is on the runner because a reload can evaluate this module again beside it.
const WATCHED = Symbol.for('markless.dev-server-modules.watched');
export function disposeReplacedModules(runner) {
	if (!runner?.hmrClient || runner[WATCHED]) return;
	runner[WATCHED] = true;
	const { disposeMap, dataMap } = runner.hmrClient;
	const modules = runner.evaluatedModules;
	let disposed = Promise.resolve();
	const close = (url, disposer) =>
		(disposed = disposed.then(() => disposer(dataMap.get(url))).catch((error) => console.error(error)));
	// Two runs of one module can overlap, and Vite holds one disposer per URL, so each run holds its own.
	const runs = new WeakMap();
	const ranBefore = new WeakSet(modules.idToModuleMap.values());
	const settle = (run) => {
		if (!run.replaced || !run.ended || !run.disposer) return;
		const { disposer } = run;
		run.disposer = undefined;
		if (disposeMap.get(run.url) === disposer) disposeMap.delete(run.url);
		return close(run.url, disposer);
	};
	const dispose = (mod) => {
		const run = runs.get(mod);
		if (run) {
			run.replaced = true;
			return settle(run);
		}
		// Any other module without a run never ran: the disposer under its URL is another run's.
		if (!ranBefore.delete(mod)) return;
		const disposer = disposeMap.get(mod.url);
		if (disposeMap.delete(mod.url)) return close(mod.url, disposer);
	};
	const evaluator = runner.evaluator;
	const runInlinedModule = evaluator.runInlinedModule.bind(evaluator);
	evaluator.runInlinedModule = async (context, code, mod) => {
		await dispose(mod);
		const run = { url: mod.url, replaced: modules.getModuleById(mod.id) !== mod };
		runs.set(mod, run);
		const meta = context[${JSON.stringify(ssrImportMetaKey)}];
		let hot;
		context[${JSON.stringify(ssrImportMetaKey)}] = Object.defineProperties({}, {
			...Object.getOwnPropertyDescriptors(meta),
			hot: {
				enumerable: true,
				get() {
					if (hot) return hot;
					// Vite may hand every run of a module the same object, so each run gets its own on top of it.
					hot = Object.create(meta.hot, {
						dispose: {
							value(disposer) {
								meta.hot.dispose(disposer);
								run.disposer = disposer;
								settle(run);
							},
						},
					});
					return hot;
				},
			},
		});
		try {
			return await runInlinedModule(context, code, mod);
		} finally {
			run.ended = true;
			settle(run);
		}
	};
	const invalidateModule = modules.invalidateModule.bind(modules);
	modules.invalidateModule = (mod) => {
		dispose(mod);
		invalidateModule(mod);
	};
	const clear = modules.clear.bind(modules);
	modules.clear = () => {
		for (const mod of modules.idToModuleMap.values()) dispose(mod);
		clear();
	};
	const load = runner.import.bind(runner);
	runner.import = async (url) => {
		await disposed;
		return load(url);
	};
	// A request racing a reload can replace an evaluated module through its own fetch.
	const getModuleInformation = runner.getModuleInformation.bind(runner);
	runner.getModuleInformation = async (url, importer, cached) => {
		const evaluated = typeof cached === 'object' && cached.evaluated;
		const mod = await getModuleInformation(url, importer, cached);
		if (evaluated && !mod.evaluated) await disposed;
		return mod;
	};
}
export const disposeInEveryEnvironment = () => {
	for (const environment of Object.values(globalThis.__nitro_vite_envs__ ?? {})) disposeReplacedModules(environment?.runner);
};
export default function devServerModules(nitroApp) {
	disposeInEveryEnvironment();
	nitroApp.hooks.hook('request', disposeInEveryEnvironment);
}
`;
