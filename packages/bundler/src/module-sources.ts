import { basename } from 'pathe';
import { parseSync } from 'rolldown/experimental';
import type { BuildEnvironment, DevEnvironment, Plugin } from 'vite';
import { bundledFile } from './bundled-file.ts';
import { forgetStoredFiles } from './installed-files.ts';
import { pathname } from './virtual-ids.ts';

/** The original text of the modules a compile looks at beyond its own, each read once per build. */
export type ModuleSources = {
	/** The file's text as the build's own plugins load it; undefined when there is no such file. */
	textOf(context: object, file: string): Promise<string | undefined>;
	/** Whether the build finds a file there. */
	has(context: object, file: string): Promise<boolean>;
	/** Drops one file's text after an edit. */
	changed(file: string): void;
	/** Drops every text the context's environment read. */
	forget(context: object): void;
};

export type AuthoredSources = {
	/** Like `textOf`, before the build writes the lists of folders into it. */
	authoredTextOf(context: object, file: string): Promise<string | undefined>;
};

export type TextLoader = Pick<DevEnvironment['pluginContainer'], 'load'>;

type SourceContext = {
	readonly environment?: DevEnvironment | BuildEnvironment;
	resolve?(
		id: string,
		importer?: string,
		options?: { readonly skipSelf?: boolean },
	): Promise<{ readonly id: string } | null>;
};

/** How one environment of a Vite build or dev server finds and loads a file. */
type Bundler = {
	find(file: string): Promise<{ readonly id: string } | null>;
	loader(): TextLoader | Promise<TextLoader>;
};

const OUTSIDE_VITE = {};

/** Asks the Vite build or dev server its plugin is part of; without one, Rolldown reads each file by path. */
export function createModuleSources(
	openBuildLoader?: (environment: BuildEnvironment) => Promise<TextLoader>,
	written?: {
		/** What a module's text stands for where the build writes part of it. */
		expand(context: object, file: string, text: string): Promise<string>;
		/** The text of a module the build writes whole. */
		moduleText(context: object, file: string): Promise<string | undefined>;
		isListModule(file: string): boolean;
	},
): ModuleSources & AuthoredSources & { readonly plugin: Plugin } {
	let insideVite = false;
	const textsByEnvironment = new Map<object, Map<string, Promise<string | undefined>>>();
	const buildLoaders = new WeakMap<BuildEnvironment, Promise<TextLoader>>();
	const environmentOf = (context: object): object =>
		(context as SourceContext).environment ?? OUTSIDE_VITE;

	const bundlerOf = (context: SourceContext): Bundler | undefined => {
		const { environment } = context;
		if (!insideVite || !environment) return undefined;
		if (environment.mode === 'dev') {
			const { pluginContainer } = environment;
			return {
				find: (file) => pluginContainer.resolveId(file),
				loader: () => pluginContainer,
			};
		}
		if (environment.mode !== 'build' || !openBuildLoader || !context.resolve) return undefined;
		return {
			find: (file) => context.resolve!(file, undefined, { skipSelf: true }),
			// `this.load` would add the module to the graph, and wait for a transform that can be waiting for this read.
			loader() {
				let loader = buildLoaders.get(environment);
				if (!loader) buildLoaders.set(environment, (loader = openBuildLoader(environment)));
				return loader;
			},
		};
	};
	const has = async (context: SourceContext, file: string): Promise<boolean> => {
		if (written?.isListModule(file)) return true;
		const bundler = bundlerOf(context);
		if (!bundler) return (await bundledFile(file, 'base64')) !== undefined;
		// A linked package resolves to where it really is, a folder to its index file; dev adds `?v=` to a package's file.
		const id = (await bundler.find(file))?.id;
		return id !== undefined && basename(pathname(id)) === basename(file);
	};
	const read = async (context: SourceContext, file: string): Promise<string | undefined> => {
		const bundler = bundlerOf(context);
		if (!bundler) return bundledFile(file, 'text');
		if (!(await has(context, file))) return undefined;
		const loaded = await (await bundler.loader()).load(`${file}?raw`);
		if (!loaded) return undefined;
		return defaultExportText(typeof loaded === 'string' ? loaded : loaded.code);
	};
	const changed = (file: string) => {
		forgetStoredFiles();
		for (const texts of textsByEnvironment.values()) texts.delete(file);
	};

	const authoredText = (context: object, file: string) => {
		const environment = environmentOf(context);
		let texts = textsByEnvironment.get(environment);
		if (!texts) textsByEnvironment.set(environment, (texts = new Map()));
		const known = texts.get(file);
		if (known) return known;
		const text = read(context, file).catch(async (error) => {
			if (texts.get(file) === text) texts.delete(file);
			if (!(await has(context, file))) return undefined;
			throw error;
		});
		texts.set(file, text);
		return text;
	};

	return {
		has,
		authoredTextOf: authoredText,
		async textOf(context, file) {
			if (!written) return authoredText(context, file);
			if (written.isListModule(file)) return written.moduleText(context, file);
			const text = await authoredText(context, file);
			return text === undefined ? text : written.expand(context, file, text);
		},
		changed,
		forget(context) {
			forgetStoredFiles();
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
