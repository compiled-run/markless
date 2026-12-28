import {
	isMarklessSourceFile,
	MARKLESS_SOURCE_ENDING_PATTERN,
} from '@markless/compiler/source-files';
import type { Plugin } from 'vite';
import { appPrefixes, CollectionLoader, type IconApp } from './collection-loader.ts';
import { packName } from './naming.ts';
import type { IconsOptions, ResolvedIconsOptions } from './options.ts';
import { PACK_PREFIXES } from './pack-prefixes.ts';
import { transformMdx } from './transform/mdx.ts';
import { transformTsrx } from './transform/tsrx.ts';

export type { IconPackOptions, IconsOptions } from './options.ts';

export const ICON_SOURCE_ID = new RegExp(`\\.(?:${MARKLESS_SOURCE_ENDING_PATTERN}|mdx)(?:$|[?#])`);

export function icons(input: IconsOptions = {}): Plugin {
	const transform = iconSourceTransform(input);
	return {
		name: '@markless/ui',
		enforce: 'pre',
		transform: {
			order: 'pre',
			filter: { id: ICON_SOURCE_ID },
			async handler(code, id) {
				const filename = id.split(/[?#]/, 1)[0]!;
				// The phone build runs this hook without Vite, so without an environment.
				const root = this.environment?.config.root;
				const app: IconApp | undefined =
					root === undefined
						? undefined
						: {
								root,
								resolve: async (specifier, importer) =>
									(await this.resolve(specifier, importer))?.id,
							};
				const { code: transformed, warnings } = await transform(code, filename, app);
				for (const message of warnings) this.warn(message);
				if (transformed === undefined) return;
				if (input.debug) this.info(`@markless/ui: transformed ${filename}`);
				return { code: transformed, map: null };
			},
		},
	};
}

/**
 * The plugin's rewrite without Vite: each icon tag in a `.tsui` or `.mdx` source becomes its inline `<svg>`, for a build
 * that reads sources itself (a phone app's).
 */
export function iconSourceTransform(
	input: IconsOptions = {},
): (
	code: string,
	filename: string,
	app?: IconApp,
) => Promise<{ code: string | undefined; warnings: string[] }> {
	const known = resolveOptions(input);
	const loader = new CollectionLoader(known);
	let withAppPacks: Promise<ResolvedIconsOptions> | undefined;
	const optionsFor = (app: IconApp | undefined) => {
		if (!app || input.availableCollections) return known;
		return (withAppPacks ??= appPrefixes(app.root).then((prefixes) =>
			prefixes.length === 0 ? known : resolveOptions(input, prefixes),
		));
	};
	// Each query variant of one file (`?markless-symbols`, `?markless-render-data`, ...) arrives with the same code.
	const lastByFile = new Map<
		string,
		{ code: string; result: Promise<{ code: string | undefined; warnings: string[] }> }
	>();
	return (code, filename, app) => {
		let last = lastByFile.get(filename);
		if (last?.code !== code) {
			const warnings: string[] = [];
			const diagnostic = (message: string) => warnings.push(message);
			const transformed = async () => {
				const options = await optionsFor(app);
				if (isMarklessSourceFile(filename))
					return transformTsrx(code, filename, options, loader, diagnostic, app);
				if (filename.endsWith('.mdx'))
					return transformMdx(code, filename, options, loader, diagnostic, app);
				return undefined;
			};
			last = { code, result: transformed().then((value) => ({ code: value, warnings })) };
			lastByFile.set(filename, last);
			last.result.catch(() => lastByFile.delete(filename));
		}
		return last.result;
	};
}

function resolveOptions(
	input: IconsOptions,
	appPacks: readonly string[] = [],
): ResolvedIconsOptions {
	const prefixes = [...(input.availableCollections ?? PACK_PREFIXES), ...appPacks];
	if (input.collections) {
		prefixes.push(
			...(input.collections instanceof Map
				? input.collections.keys()
				: Object.keys(input.collections)),
		);
	}
	const byName = new Map<string, string[]>();
	for (const prefix of prefixes) {
		const name = packName(prefix);
		if (!name)
			throw new Error(
				`@markless/ui: collection prefix ${prefix} does not produce a pack name`,
			);
		const group = byName.get(name) ?? [];
		if (!group.includes(prefix)) group.push(prefix);
		byName.set(name, group);
	}
	for (const [name, group] of byName) {
		if (group.length < 2) continue;
		throw new Error(
			`@markless/ui: pack name ${name} is ambiguous between ${group.join(' and ')}; name one explicitly, for example packs: { ${name}: { iconifyPrefix: '${group[0]!}' } }`,
		);
	}
	const packs = new Map([...byName].map(([name, group]) => [name, group[0]!]));
	for (const [name, value] of Object.entries(input.packs ?? {}))
		packs.set(name, value.iconifyPrefix);
	return {
		debug: input.debug ?? false,
		importSources: new Set(input.importSources ?? ['@markless/ui']),
		packs,
		collections: input.collections,
		loadCollection: input.loadCollection,
	};
}
