import { parseSync } from 'rolldown/experimental';
import type { Plugin } from 'vite';
import type { BuildHost } from './build-host.ts';
import { SOURCE_TEXT_QUERY, SOURCE_TEXT_REQUEST } from './virtual-ids.ts';

/** The original text of the modules a compile looks at beyond its own, each read once per build. */
export type ModuleSources = {
	readonly host: BuildHost;
	/** The file's text as the build's own plugins load it; undefined when there is no such file. */
	textOf(context: object, file: string): Promise<string | undefined>;
	/** Drops one file's text after an edit. */
	changed(file: string): void;
	/** Drops every text the context's environment read. */
	forget(context: object): void;
};

type LoadedCode = string | { readonly code?: string } | null | undefined;

type SourceContext = {
	readonly environment?: {
		readonly mode?: string;
		readonly pluginContainer?: { load(id: string): Promise<LoadedCode> };
	};
	load?(input: { readonly id: string }): Promise<unknown>;
};

const OUTSIDE_VITE = {};

/** Reads through the host alone until its plugin is part of a Vite build or dev server, which then load every text. */
export function createModuleSources(host: BuildHost): ModuleSources & { readonly plugin: Plugin } {
	let insideVite = false;
	const textsByEnvironment = new Map<object, Map<string, Promise<string | undefined>>>();
	const loadedByEnvironment = new WeakMap<object, Map<string, string>>();
	const environmentOf = (context: object): object =>
		(context as SourceContext).environment ?? OUTSIDE_VITE;

	const fromBundler = async (
		context: SourceContext,
		file: string,
	): Promise<string | undefined> => {
		const { environment } = context;
		if (!insideVite || !environment) return undefined;
		if (environment.mode === 'build' && context.load) {
			await context.load({ id: `${file}${SOURCE_TEXT_QUERY}` });
			return loadedByEnvironment.get(environment)?.get(file);
		}
		if (environment.mode !== 'dev' || !environment.pluginContainer) return undefined;
		// A dev server's `this.load` waits for the module's transform, which can be waiting for this read.
		const loaded = await environment.pluginContainer.load(`${file}?raw`);
		const code = typeof loaded === 'string' ? loaded : loaded?.code;
		return code === undefined ? undefined : defaultExportText(code);
	};
	const read = async (context: SourceContext, file: string) =>
		host.isFile(file) ? ((await fromBundler(context, file)) ?? host.readText(file)) : undefined;
	const changed = (file: string) => {
		for (const texts of textsByEnvironment.values()) texts.delete(file);
	};

	return {
		host,
		textOf(context, file) {
			const environment = environmentOf(context);
			let texts = textsByEnvironment.get(environment);
			if (!texts) textsByEnvironment.set(environment, (texts = new Map()));
			const known = texts.get(file);
			if (known) return known;
			const text = read(context, file).catch((error) => {
				if (texts.get(file) === text) texts.delete(file);
				if (!host.isFile(file)) return undefined;
				throw error;
			});
			texts.set(file, text);
			return text;
		},
		changed,
		forget(context) {
			const environment = environmentOf(context);
			textsByEnvironment.delete(environment);
			loadedByEnvironment.delete(environment);
		},
		plugin: {
			name: 'markless:module-sources',
			enforce: 'pre',
			sharedDuringBuild: true,
			configResolved() {
				insideVite = true;
			},
			watchChange: changed,
			transform: {
				order: 'pre',
				filter: { id: SOURCE_TEXT_REQUEST },
				// The text is all that is wanted; an empty module keeps its imports out of the build.
				handler(code, id) {
					let loaded = loadedByEnvironment.get(this.environment);
					if (!loaded) loadedByEnvironment.set(this.environment, (loaded = new Map()));
					loaded.set(id.slice(0, -SOURCE_TEXT_QUERY.length), code);
					return { code: 'export {};', map: null, moduleType: 'js' };
				},
			},
		},
	};
}

/** The string a `?raw` module exports. */
export function defaultExportText(code: string): string | undefined {
	for (const statement of parseSync('raw.js', code).program.body) {
		if (statement.type !== 'ExportDefaultDeclaration') continue;
		const value = statement.declaration;
		if (value.type === 'Literal' && typeof value.value === 'string') return value.value;
	}
	return undefined;
}
