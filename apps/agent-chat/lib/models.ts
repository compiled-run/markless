// What the model picker shows, by the rules of T3's web app (providerInstances.ts, modelOrdering.ts, ModelPickerContent.tsx).
import { rankModelPickerSearch } from '@t3tools/client-runtime/model-search';
import { groupModelsBySubProvider } from '@t3tools/client-runtime/providerSubProviders';
import {
	normalizeProviderAccentColor,
	resolveProviderInstanceDisplayName,
	resolveProviderInstanceInitials,
} from '@t3tools/client-runtime/state/provider-instance-display';
import {
	defaultInstanceIdForDriver,
	type ProviderOptionDescriptor,
	type ServerProvider,
	type ServerSettings,
} from '@t3tools/contracts';
import { resolveModelFavoriteSlug, resolveModelPreferences } from '@t3tools/shared/serverSettings';
import { type ModelOptions, optionsFor } from './effort.ts';

export interface ModelChoice {
	readonly instanceId: string;
	readonly model: string;
	readonly options: ModelOptions;
}

export interface ProviderRow {
	readonly id: string;
	readonly driver: string;
	readonly name: string;
	readonly initials: string;
	readonly accent: string;
	/** Its models can be picked. */
	readonly ready: boolean;
	/** The name, and why it cannot be used when it cannot. */
	readonly title: string;
	readonly backends: ReadonlyArray<{ readonly name: string; readonly unavailableReason: string }>;
}

export interface ModelRow {
	readonly key: string;
	readonly instanceId: string;
	readonly slug: string;
	readonly name: string;
	readonly shortName: string;
	readonly backend: string;
	readonly driver: string;
	readonly provider: string;
	readonly initials: string;
	readonly accent: string;
	readonly isNew: boolean;
	readonly isOlder: boolean;
	readonly isDefault: boolean;
	readonly isCustom: boolean;
	readonly isFavorite: boolean;
	readonly options: readonly ProviderOptionDescriptor[];
}

export interface ModelCatalog {
	readonly providers: readonly ProviderRow[];
	readonly models: readonly ModelRow[];
}

export const NO_MODELS: ModelCatalog = { providers: [], models: [] };
export const FAVORITES = 'favorites';

export function modelKey(choice: Pick<ModelChoice, 'instanceId' | 'model'>): string {
	return `${choice.instanceId}:${choice.model}`;
}

function isReady(provider: ServerProvider): boolean {
	if (!provider.enabled || provider.availability === 'unavailable') return false;
	if (provider.status === 'ready') return true;
	if (provider.subProviders !== undefined) {
		if (provider.status !== 'warning') return false;
		const usable = new Set(
			provider.subProviders
				.filter((each) => each.unavailableReason === undefined)
				.map((each) => each.name),
		);
		return provider.models.some(
			(model) => model.subProvider !== undefined && usable.has(model.subProvider),
		);
	}
	if (provider.modelsRetained === true) return true;
	return (
		provider.status === 'warning' &&
		provider.installed &&
		provider.auth.status === 'authenticated' &&
		provider.models.length > 0
	);
}

function titleOf(provider: ServerProvider, name: string): string {
	if (provider.status === 'disabled') return `${name}: Disabled in settings.`;
	if (provider.status === 'ready' && provider.availability !== 'unavailable') return name;
	const state =
		provider.status === 'error'
			? 'Unavailable.'
			: provider.status === 'warning'
				? 'Limited.'
				: 'Not ready.';
	const message = provider.message?.trim();
	return `${name}: ${state}${message ? ` ${message}` : ''}`;
}

function withoutLeading(name: string, backend: string | undefined): string {
	if (!backend || !name.toLowerCase().startsWith(backend.toLowerCase())) return name;
	return (
		name
			.slice(backend.length)
			.replace(/^\s*[.:/-]\s*|^\s+/, '')
			.trim() || name
	);
}

/** Every enabled provider, a driver's own first and its extra accounts after it, with their models in picker order. */
export function modelCatalog(
	providers: ReadonlyArray<ServerProvider>,
	settings: ServerSettings | null,
): ModelCatalog {
	const drivers = [...new Set(providers.map((provider) => provider.driver))];
	const isOwn = (provider: ServerProvider) =>
		provider.instanceId === defaultInstanceIdForDriver(provider.driver);
	const enabled = drivers.flatMap((driver) => {
		const group = providers.filter(
			(provider) => provider.driver === driver && provider.enabled,
		);
		return [...group.filter(isOwn), ...group.filter((provider) => !isOwn(provider))];
	});
	const entries = enabled.map((provider) => ({
		provider,
		instanceId: provider.instanceId,
		driverKind: provider.driver,
		enabled: provider.enabled,
		displayName: resolveProviderInstanceDisplayName(provider),
	}));
	const preferences =
		settings === null
			? { favorites: [], providerModelPreferences: {} }
			: resolveModelPreferences(settings);
	const favorites = new Set(
		preferences.favorites.map((each) =>
			modelKey({ instanceId: each.provider, model: resolveModelFavoriteSlug(enabled, each) }),
		),
	);
	const rows: ProviderRow[] = [];
	const models: ModelRow[] = [];
	for (const entry of entries) {
		const { provider, displayName } = entry;
		const initials = resolveProviderInstanceInitials(entry, entries);
		const accent = normalizeProviderAccentColor(provider.accentColor) ?? '';
		const ready = isReady(provider);
		rows.push({
			id: provider.instanceId,
			driver: provider.driver,
			name: displayName,
			initials,
			accent,
			ready,
			title: titleOf(provider, displayName),
			backends: (provider.subProviders ?? []).map((each) => ({
				name: each.name,
				unavailableReason: each.unavailableReason ?? '',
			})),
		});
		if (!ready) continue;
		const saved = (
			preferences.providerModelPreferences as Record<
				string,
				{ hiddenModels: readonly string[]; modelOrder: readonly string[] }
			>
		)[provider.instanceId];
		const place = (slug: string) => {
			const at = saved?.modelOrder.indexOf(slug) ?? -1;
			return at === -1 ? Number.POSITIVE_INFINITY : at;
		};
		const shown = provider.models
			.filter((model) => !saved?.hiddenModels.includes(model.slug))
			.map((model, index) => ({ model, index }))
			.sort((a, b) =>
				place(a.model.slug) === place(b.model.slug)
					? a.index - b.index
					: place(a.model.slug) - place(b.model.slug),
			);
		for (const { model } of shown) {
			const key = modelKey({ instanceId: provider.instanceId, model: model.slug });
			models.push({
				key,
				instanceId: provider.instanceId,
				slug: model.slug,
				name: withoutLeading(model.name, model.subProvider),
				shortName: withoutLeading(model.shortName ?? model.name, model.subProvider),
				backend: model.subProvider ?? '',
				driver: provider.driver,
				provider: displayName,
				initials,
				accent,
				isNew: model.badge === 'new',
				isOlder: model.isLegacy === true,
				isDefault: model.isDefault === true,
				isCustom: model.isCustom,
				isFavorite: favorites.has(key),
				options: model.capabilities?.optionDescriptors ?? [],
			});
		}
	}
	return { providers: rows, models };
}

function defaultModel(catalog: ModelCatalog, provider: ProviderRow): ModelChoice | null {
	const models = catalog.models.filter((model) => model.instanceId === provider.id);
	const model =
		models.find((each) => each.isDefault && !each.isCustom) ??
		models.find((each) => !each.isCustom) ??
		models[0];
	return model ? { instanceId: model.instanceId, model: model.slug, options: [] } : null;
}

// A helper because a handler may not read `picked[key]` from a shared store itself (MARKLESS_STATE_DYNAMIC_PATH_READ).
export function pickedModel(
	picked: Readonly<Record<string, ModelChoice>>,
	key: string,
): ModelChoice | null {
	return picked[key] ?? null;
}

/** The model picked for `key` and not sent yet, the open thread's own, or for a new thread the first one that can run. */
export function chosenModel(
	picked: Readonly<Record<string, ModelChoice>>,
	key: string,
	current: ModelChoice | null,
	catalog: ModelCatalog,
): ModelChoice | null {
	const known = pickedModel(picked, key) ?? current;
	if (known) return known;
	for (const provider of catalog.providers) {
		const choice = provider.ready ? defaultModel(catalog, provider) : null;
		if (choice) return choice;
	}
	return null;
}

/** `key` picked while `from` was chosen: the options both models take stay as they are. */
export function changedModel(
	catalog: ModelCatalog,
	from: ModelChoice | null,
	key: string,
): ModelChoice | null {
	const model = catalog.models.find((each) => each.key === key);
	return model
		? {
				instanceId: model.instanceId,
				model: model.slug,
				options: optionsFor(model.options, from?.options ?? []),
			}
		: null;
}

export interface PickerItem {
	readonly key: string;
	readonly kind: 'model' | 'older' | 'backend';
	readonly label: string;
	readonly note: string;
	readonly instanceId: string;
	readonly slug: string;
	readonly provider: string;
	readonly initials: string;
	readonly accent: string;
	readonly isNew: boolean;
	readonly isFavorite: boolean;
	readonly isSelected: boolean;
	readonly isOpen: boolean;
	readonly disabled: boolean;
}

export interface RailItem extends ProviderRow {
	readonly disabled: boolean;
	readonly hint: string;
}

export function railItems(catalog: ModelCatalog, lockedTo: string): RailItem[] {
	const items = catalog.providers.map((provider) => {
		const elsewhere = lockedTo !== '' && provider.driver !== lockedTo;
		return {
			...provider,
			disabled: !provider.ready || elsewhere,
			hint:
				elsewhere && provider.ready
					? `${provider.name} is unavailable in this thread. Start a new thread to switch providers.`
					: provider.title,
			elsewhere,
		};
	});
	return [...items.filter((item) => !item.elsewhere), ...items.filter((item) => item.elsewhere)];
}

const section = (kind: 'older' | 'backend', instanceId: string, name: string) =>
	`${kind}:${instanceId}:${name}`;

/** The tab and the sections the picker opens with: favorites when one can be picked, and what holds the chosen model unfolded. */
export function openingView(
	catalog: ModelCatalog,
	choice: ModelChoice | null,
	lockedTo: string,
): { readonly tab: string; readonly open: string[] } {
	const instanceId =
		choice?.instanceId ?? catalog.providers.find((provider) => provider.ready)?.id ?? FAVORITES;
	const active = choice && catalog.models.find((model) => model.key === modelKey(choice));
	const open: string[] = [];
	if (active?.isOlder && !active.isFavorite) open.push(section('older', instanceId, ''));
	if (active?.backend) open.push(section('backend', instanceId, active.backend));
	return {
		tab:
			lockedTo === '' && catalog.models.some((model) => model.isFavorite)
				? FAVORITES
				: instanceId,
		open,
	};
}

export function pickerItems(input: {
	readonly catalog: ModelCatalog;
	readonly tab: string;
	readonly query: string;
	readonly open: readonly string[];
	readonly choice: ModelChoice | null;
	readonly lockedTo: string;
}): PickerItem[] {
	const { catalog, tab, query, open } = input;
	const selected = input.choice ? modelKey(input.choice) : '';
	const item = (model: ModelRow): PickerItem => ({
		key: model.key,
		kind: 'model',
		label: model.name,
		note: model.backend,
		instanceId: model.instanceId,
		slug: model.slug,
		provider: model.provider,
		initials: model.initials,
		accent: model.accent,
		isNew: model.isNew,
		isFavorite: model.isFavorite,
		isSelected: model.key === selected,
		isOpen: false,
		disabled: false,
	});
	const heading = (
		kind: 'older' | 'backend',
		key: string,
		label: string,
		note: string,
		disabled: boolean,
	): PickerItem => ({
		key,
		kind,
		label,
		note,
		instanceId: tab,
		slug: '',
		provider: '',
		initials: '',
		accent: '',
		isNew: false,
		isFavorite: false,
		isSelected: false,
		isOpen: open.includes(key),
		disabled,
	});
	const usable =
		input.lockedTo === ''
			? catalog.models
			: catalog.models.filter((model) => model.driver === input.lockedTo);
	if (query.trim() !== '') {
		return rankModelPickerSearch(usable, query, (model) => ({
			name: model.name,
			slug: model.slug,
			shortName: model.shortName,
			...(model.backend ? { subProvider: model.backend } : {}),
			driverKind: model.driver,
			providerDisplayName: model.provider,
			isFavorite: model.isFavorite,
		})).map(item);
	}
	if (tab === FAVORITES) return usable.filter((model) => model.isFavorite).map(item);
	const models = usable.filter((model) => model.instanceId === tab);
	const ordered = [
		...models.filter((model) => model.isFavorite),
		...models.filter((model) => !model.isFavorite),
	];
	const backends = catalog.providers.find((provider) => provider.id === tab)?.backends ?? [];
	if (backends.length > 0) {
		const { ungrouped, groups } = groupModelsBySubProvider(
			ordered,
			backends.map((each) => ({
				name: each.name,
				...(each.unavailableReason ? { unavailableReason: each.unavailableReason } : {}),
			})),
			(model) => model.backend,
		);
		return [
			...ungrouped.map(item),
			...groups.flatMap(({ subProvider, models: inside }) => {
				const key = section('backend', tab, subProvider.name);
				const note =
					subProvider.unavailableReason ??
					`${inside.length} ${inside.length === 1 ? 'model' : 'models'}`;
				const head = heading(
					'backend',
					key,
					subProvider.name,
					note,
					subProvider.unavailableReason !== undefined,
				);
				return [head, ...(head.isOpen ? inside.map(item) : [])];
			}),
		];
	}
	const isOlder = (model: ModelRow) => model.isOlder && !model.isFavorite;
	const older = ordered.filter(isOlder);
	const current = ordered.filter((model) => !isOlder(model)).map(item);
	if (older.length === 0) return current;
	const key = section('older', tab, '');
	const shown = open.includes(key);
	return [
		...current,
		...(shown ? older.map(item) : []),
		heading('older', key, shown ? 'Show less' : 'Show more', '', false),
	];
}

/** The key `step` items from `from`, skipping what cannot be picked and wrapping at the ends. */
export function nextKey(items: readonly PickerItem[], from: string, step: 1 | -1): string {
	const usable = items.filter((item) => !item.disabled);
	const at = usable.findIndex((item) => item.key === from);
	if (at === -1) return (step === 1 ? usable[0] : usable.at(-1))?.key ?? '';
	return usable[(at + step + usable.length) % usable.length]!.key;
}

/** The highlighted key while it is still listed, else the chosen model's, else the first that can be picked. */
export function highlightedKey(items: readonly PickerItem[], wanted: string): string {
	const usable = items.filter((item) => !item.disabled);
	return (
		(
			usable.find((item) => item.key === wanted) ??
			usable.find((item) => item.isSelected) ??
			usable[0]
		)?.key ?? ''
	);
}
