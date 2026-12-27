import { parseSync } from 'rolldown/experimental';
import type { BuildEnvironment, DevEnvironment, Plugin } from 'vite';
import type { BuildHost } from './build-host.ts';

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

export type TextLoader = Pick<DevEnvironment['pluginContainer'], 'load'>;

type SourceContext = { readonly environment?: DevEnvironment | BuildEnvironment };

const OUTSIDE_VITE = {};

/** Reads through the host alone until its plugin is part of a Vite build or dev server, which then load every text. */
export function createModuleSources(
	host: BuildHost,
	openBuildLoader?: (environment: BuildEnvironment) => Promise<TextLoader>,
): ModuleSources & { readonly plugin: Plugin } {
	let insideVite = false;
	const textsByEnvironment = new Map<object, Map<string, Promise<string | undefined>>>();
	const buildLoaders = new WeakMap<BuildEnvironment, Promise<TextLoader>>();
	const environmentOf = (context: object): object =>
		(context as SourceContext).environment ?? OUTSIDE_VITE;

	const loaderOf = (
		environment: DevEnvironment | BuildEnvironment,
	): TextLoader | Promise<TextLoader> | undefined => {
		if (environment.mode === 'dev') return environment.pluginContainer;
		if (environment.mode !== 'build' || !openBuildLoader) return undefined;
		let loader = buildLoaders.get(environment);
		if (!loader) {
			loader = openBuildLoader(environment);
			buildLoaders.set(environment, loader);
		}
		return loader;
	};
	// `this.load` would add the module to the graph, and wait for a transform that can be waiting for this read.
	const fromBundler = async (
		{ environment }: SourceContext,
		file: string,
	): Promise<string | undefined> => {
		if (!insideVite || !environment) return undefined;
		const loaded = await (await loaderOf(environment))?.load(`${file}?raw`);
		if (!loaded) return undefined;
		return defaultExportText(typeof loaded === 'string' ? loaded : loaded.code);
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
			textsByEnvironment.delete(environmentOf(context));
		},
		plugin: {
			name: 'markless:module-sources',
			enforce: 'pre',
			sharedDuringBuild: true,
			configResolved() {
				insideVite = true;
			},
			watchChange: changed,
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
