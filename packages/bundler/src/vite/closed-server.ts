import type { DevEnvironment, Plugin } from 'vite';

/** Node never unloads a Vite config, and its plugins keep the server they were given, so a server that closes gives up its modules. */
export function emptyClosedServer(): Plugin {
	return {
		name: 'markless:empty-closed-server',
		configureServer(server) {
			for (const environment of Object.values(server.environments)) {
				const close = environment.close.bind(environment);
				// Not in `closeBundle`: a server runner still fetches modules until the whole close has ended.
				environment.close = async () => {
					await close();
					emptyModuleGraph(environment.moduleGraph);
				};
			}
		},
	};
}

function emptyModuleGraph(graph: DevEnvironment['moduleGraph']) {
	for (const modules of [graph.idToModuleMap, graph.urlToModuleMap])
		for (const module of modules.values()) {
			module.transformResult = null;
			module.importers.clear();
			module.importedModules.clear();
		}
	graph.urlToModuleMap.clear();
	graph.idToModuleMap.clear();
	graph.etagToModuleMap.clear();
	graph.fileToModulesMap.clear();
}
