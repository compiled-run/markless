import type { IconifyJSON } from '@iconify/types';
import { getIconData, iconToSVG } from '@iconify/utils';
import { parse } from '@markless/yuku';
import { iconProperty, nearestName } from './naming.ts';
import type { ResolvedIconsOptions } from './options.ts';

export interface ResolvedIcon {
	body: string;
	attributes: { width?: string; height?: string; viewBox: string };
	iconName: string;
}

/** The app being built: where it is, and how its build finds a package's file. */
export interface IconApp {
	root: string;
	resolve(specifier: string, importer: string): Promise<string | undefined>;
}

export class CollectionLoader {
	readonly #options: ResolvedIconsOptions;
	readonly #collections = new Map<string, Promise<IconifyJSON>>();
	readonly #lookups = new Map<string, Map<string, string>>();

	constructor(options: ResolvedIconsOptions) {
		this.#options = options;
	}

	async icon(
		prefix: string,
		property: string,
		file: string,
		pack: string,
		diagnostic?: (message: string) => void,
		app?: IconApp,
	): Promise<ResolvedIcon> {
		const collection = await this.collection(prefix, file, pack, property, app);
		let lookup = this.#lookups.get(prefix);
		if (!lookup) {
			lookup = new Map<string, string>();
			for (const name of [...Object.keys(collection.icons), ...Object.keys(collection.aliases ?? {})]) {
				lookup.set(iconProperty(name), name);
			}
			this.#lookups.set(prefix, lookup);
		}
		const iconName = lookup.get(property.toLowerCase());
		if (!iconName) {
			const nearest = nearestName(property, lookup.keys());
			throw new Error(
				`@markless/ui: ${file}: unknown icon ${pack}.${property}${nearest ? `; nearest name is ${pack}.${nearest}` : ''}`,
			);
		}
		const data = getIconData(collection, iconName);
		if (!data) throw new Error(`@markless/ui: ${file}: could not resolve ${pack}.${property}`);
		const svg = iconToSVG(data);
		const sanitized = sanitizeBody(svg.body);
		if (sanitized.changed) {
			diagnostic?.(
				`@markless/ui: ${file}: sanitized unsupported SVG source in ${pack}.${property} (${iconName})`,
			);
		}
		const parsed = parse(`<svg>${sanitized.body}</svg>`);
		const fatal = parsed.diagnostics.find((item) => item.severity === 'error');
		if (fatal) {
			throw new Error(
				`@markless/ui: ${file}: unsupported SVG source in ${pack}.${property} (${iconName}): ${fatal.message}`,
			);
		}
		return { ...svg, body: sanitized.body, iconName };
	}

	private collection(
		prefix: string,
		file: string,
		pack: string,
		property: string,
		app: IconApp | undefined,
	) {
		let pending = this.#collections.get(prefix);
		if (!pending) {
			pending = this.load(prefix, app);
			this.#collections.set(prefix, pending);
		}
		return pending.catch((error: unknown) => {
			this.#collections.delete(prefix);
			throw new Error(
				`@markless/ui: ${file}: failed to load pack ${pack} (${prefix}) for ${pack}.${property}: ${error instanceof Error ? error.message : String(error)}`,
			);
		});
	}

	private async load(prefix: string, app: IconApp | undefined): Promise<IconifyJSON> {
		const injected =
			this.#options.collections instanceof Map
				? this.#options.collections.get(prefix)
				: this.#options.collections?.[prefix];
		if (injected) return injected;
		const loaded = await this.#options.loadCollection?.(prefix);
		if (loaded) return loaded;
		return readCollection(prefix, app);
	}
}

/** A pack's icon data: the app's per-pack package first, then its whole-set package, then the one this package brings. */
export async function readCollection(prefix: string, app?: IconApp): Promise<IconifyJSON> {
	const wholeSet = `@iconify/json/json/${prefix}.json`;
	if (app) {
		for (const specifier of [`@iconify-json/${prefix}/icons.json`, wholeSet]) {
			const file = await app
				.resolve(specifier, `${app.root}/package.json`)
				.catch(() => undefined);
			if (file) return importJson<IconifyJSON>(fileUrl(file));
		}
	}
	try {
		return await importJson<IconifyJSON>(wholeSet);
	} catch (cause) {
		throw new Error(
			`@markless/ui: collection ${prefix} is not installed; add @iconify-json/${prefix} for this pack alone, or @iconify/json for every pack`,
			{ cause },
		);
	}
}

interface PackageDependencies {
	dependencies?: Record<string, string>;
	devDependencies?: Record<string, string>;
	optionalDependencies?: Record<string, string>;
	peerDependencies?: Record<string, string>;
}

const PACK_PACKAGE = '@iconify-json/';

/** Prefixes of the per-pack packages named by the app's package.json or one in a folder above it. */
export async function appPrefixes(root: string): Promise<string[]> {
	const parts = root.split('/');
	const folders = parts.map((_, index) => parts.slice(0, parts.length - index).join('/'));
	const manifests = await Promise.all(
		folders.map((folder) =>
			importJson<PackageDependencies>(fileUrl(`${folder}/package.json`)).catch(
				() => undefined,
			),
		),
	);
	const names = manifests.flatMap((manifest) =>
		Object.keys({
			...manifest?.dependencies,
			...manifest?.devDependencies,
			...manifest?.optionalDependencies,
			...manifest?.peerDependencies,
		}),
	);
	return names
		.filter((name) => name.startsWith(PACK_PACKAGE))
		.map((name) => name.slice(PACK_PACKAGE.length));
}

async function importJson<T>(specifier: string): Promise<T> {
	const module: { default: T } = await import(/* @vite-ignore */ specifier, {
		with: { type: 'json' },
	});
	return module.default;
}

/** The `file:` URL of an absolute path spelled with forward slashes. */
export function fileUrl(path: string): string {
	const escaped = encodeURI(path).replace(/[?#]/g, encodeURIComponent);
	return `file://${path.startsWith('/') ? '' : '/'}${escaped}`;
}

function sanitizeBody(body: string): { body: string; changed: boolean } {
	let sanitized = body.replace(/\sstyle=(['"])([^'"]*[{}][^'"]*)\1/g, '');
	sanitized = sanitized.replace(/&(?!#\d+;|#x[\da-f]+;|[a-z][\w.-]*;)/gi, '&amp;');
	return { body: sanitized, changed: sanitized !== body };
}
