import type { Plugin as RolldownPlugin } from 'rolldown';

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
export const devServerModulesSource = `const watched = new WeakSet();
export function disposeReplacedModules(runner) {
	if (!runner?.hmrClient || watched.has(runner)) return;
	watched.add(runner);
	const { disposeMap, dataMap } = runner.hmrClient;
	const modules = runner.evaluatedModules;
	let disposed = Promise.resolve();
	const dispose = (mod) => {
		const disposer = disposeMap.get(mod.url);
		if (!disposer) return;
		disposeMap.delete(mod.url);
		disposed = disposed.then(() => disposer(dataMap.get(mod.url))).catch((error) => console.error(error));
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
