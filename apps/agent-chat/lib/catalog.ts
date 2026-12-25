// The server's agents and models, and the favorites it keeps for them.
import { runAtomCommand } from '@t3tools/client-runtime/state/runtime';
import { ProviderInstanceId } from '@t3tools/contracts';
import { modelFavoriteChanges, resolveModelPreferences } from '@t3tools/shared/serverSettings';
import { modelCatalog, type ModelCatalog, type ModelChoice } from './models.ts';
import { connectedClient } from './t3-client.ts';

export async function watchCatalog(
	origin: string,
	onCatalog: (catalog: ModelCatalog) => void,
): Promise<void> {
	const { registry, server, environmentId } = await connectedClient(origin);
	registry.subscribe(
		server.configValueAtom(environmentId),
		(config) => {
			if (config !== null) onCatalog(modelCatalog(config.providers, config.settings));
		},
		{ immediate: true },
	);
}

/** Asks the server for newly released models, as T3 does each time the picker opens. */
export async function refreshModels(origin: string): Promise<void> {
	const { registry, server, environmentId } = await connectedClient(origin);
	// An older server would check every agent again instead.
	if (
		registry.get(server.configValueAtom(environmentId))?.environment.capabilities
			.modelCatalogRefresh !== true
	)
		return;
	await runAtomCommand(registry, server.refreshProviders, {
		environmentId,
		input: { modelCatalogOnly: true },
	});
}

export async function saveFavorite(
	origin: string,
	choice: Pick<ModelChoice, 'instanceId' | 'model'>,
	favorite: boolean,
): Promise<string> {
	const { registry, server, environmentId } = await connectedClient(origin);
	const config = registry.get(server.configValueAtom(environmentId));
	if (config === null) return 'Favorites not saved.';
	const row = { provider: ProviderInstanceId.make(choice.instanceId), model: choice.model };
	const setModelFavorites = modelFavoriteChanges(
		config.providers,
		resolveModelPreferences(config.settings).favorites,
		row,
		favorite,
	);
	const result = await runAtomCommand(registry, server.updateSettings, {
		environmentId,
		input: { patch: { setModelFavorites } },
	});
	return result._tag === 'Success' ? '' : 'Favorites not saved.';
}
