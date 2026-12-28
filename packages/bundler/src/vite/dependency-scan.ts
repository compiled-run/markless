import { MARKLESS_SOURCE_ENDINGS } from '@markless/compiler/source-files';
import { dirname, isAbsolute, join, normalize } from 'pathe';
import {
	createIdResolver,
	type DevEnvironment,
	type Plugin,
	type Rolldown,
	type ViteDevServer,
} from 'vite';
import { listFiles, readableTextFiles } from '../build/folder-files.ts';
import { yieldToEventLoop } from '../event-loop.ts';
import type { LinkResolveContext } from '../link-driver.ts';
import { DEV_SCAN_ENTRY } from '../optimized-deps.ts';
import { pathname, TSRX_SOURCE_FILE } from '../virtual-ids.ts';

type Analysis = {
	browserImportsOf(
		context: LinkResolveContext,
		file: string,
		source: string,
		envDir: string | undefined,
	): Promise<string[]>;
	importsNotToBundle(
		context: LinkResolveContext,
		file: string,
		specifiers: readonly string[],
		envDir: string | undefined,
	): Promise<readonly string[]>;
};

type Client = {
	readonly environment: DevEnvironment;
	readonly context: {
		readonly environment: DevEnvironment;
		resolve(source: string, importer?: string): Promise<{ readonly id: string } | null>;
	};
};

const GLOB_CHARACTERS = /[()[\]{}!*?@+|\\]/g;

/**
 * Has Vite pre-bundle the packages the app's own source files use in the browser. Vite finds a package when a
 * browser asks for a module that imports it, and then reloads the page; a page here asks for its code at the first
 * click, which that reload would undo.
 */
export function dependencyScan(analysis: Analysis): Plugin {
	let client: Client | undefined;
	return {
		name: 'markless:dependency-scan',
		apply: 'serve',
		configEnvironment(name, config) {
			if ((config.consumer ?? (name === 'client' ? 'client' : 'server')) !== 'client')
				return undefined;
			return {
				optimizeDeps: {
					entries: [
						DEV_SCAN_ENTRY.replace(GLOB_CHARACTERS, '\\$&'),
						...(config.optimizeDeps?.entries ? [] : ['**/*.html']),
					],
					rolldownOptions: { plugins: [sourceFileScan(analysis, () => client)] },
				},
			};
		},
		configureServer(server) {
			const environment = clientEnvironment(server);
			if (!environment) return;
			// The app's plugins are not asked: their answer can wait for the scan that asks.
			const resolve = createIdResolver(server.config);
			client = {
				environment,
				context: {
					environment,
					resolve: async (source, importer) => {
						const id = await resolve(environment, source, importer);
						return id === undefined ? null : { id };
					},
				},
			};
		},
		// A page drawn or saved after the scan can use a package the scan did not see.
		transform: {
			order: 'pre',
			filter: { id: TSRX_SOURCE_FILE },
			handler(code, id) {
				if (client && !id.includes('/node_modules/'))
					void announce(analysis, client, pathname(id), code);
			},
		},
	};
}

function clientEnvironment(server: ViteDevServer): DevEnvironment | undefined {
	return Object.values(server.environments).find(({ config }) => config.consumer === 'client');
}

/** Asks Vite where each package is, which queues one it has not bundled yet. */
async function announce(
	analysis: Analysis,
	{ environment, context }: Client,
	file: string,
	source: string,
): Promise<void> {
	if (!environment.depsOptimizer) return;
	try {
		const imports = await analysis.browserImportsOf(
			context,
			file,
			source,
			envDirOf(environment),
		);
		for (const specifier of imports)
			if (isBare(specifier)) await environment.pluginContainer.resolveId(specifier, file);
	} catch {
		// The page's own request for the package reports what is wrong with it.
	}
}

function sourceFileScan(analysis: Analysis, clientOf: () => Client | undefined): Rolldown.Plugin {
	let scanning: Client['context'] | undefined;
	// Vite takes an import written as a full path for one that is not a file; these are files.
	const handedOut = new Set<string>();
	const textOf = readTogether();
	return {
		name: 'markless:source-file-scan',
		resolveId: {
			order: 'pre',
			async handler(id, importer, { kind }) {
				const client = clientOf();
				const context = scanning;
				if (!context || !client || importer === undefined) return null;
				if (handedOut.has(id)) return id;
				const { environment } = client;
				if (TSRX_SOURCE_FILE.test(id)) {
					const file = (await context.resolve(id, importer))?.id;
					return file && isAppFile(file) ? file : { id, external: true };
				}
				if (!isBare(id) && kind !== 'dynamic-import') return null;
				const [kept] = await analysis.importsNotToBundle(
					context,
					importer,
					[id],
					envDirOf(environment),
				);
				if (kept !== undefined) return { id, external: true };
				// Vite stops its scan at an import that leads nowhere; the page that has it names it better.
				return (await context.resolve(id, importer)) ? null : { id, external: true };
			},
		},
		load: {
			async handler(id) {
				const client = clientOf();
				if (!client) return null;
				if (normalize(id) === DEV_SCAN_ENTRY) {
					scanning = remembering(client.context);
					const files = await startsOf(client);
					for (const file of files) handedOut.add(file);
					return { code: importsOf(files), moduleType: 'js' };
				}
				const context = scanning;
				if (!context || !TSRX_SOURCE_FILE.test(id)) return null;
				const source = await textOf(id);
				if (source === undefined) return { code: '', moduleType: 'js' };
				await yieldToEventLoop();
				const imports = await analysis.browserImportsOf(
					context,
					id,
					source,
					envDirOf(client.environment),
				);
				return { code: importsOf(imports), moduleType: 'js' };
			},
		},
		buildEnd() {
			scanning = undefined;
			handedOut.clear();
		},
	};
}

/** Looks an import up once for each folder it is written in: a scan asks for the same few packages in every file. */
function remembering({ environment, resolve }: Client['context']): Client['context'] {
	const found = new Map<string, ReturnType<typeof resolve>>();
	return {
		environment,
		resolve(source, importer) {
			const key = `${importer && dirname(importer)}\0${source}`;
			const known = found.get(key) ?? resolve(source, importer);
			found.set(key, known);
			return known;
		},
	};
}

/** Reads files asked for at the same time in one go: each read is a bundler run of its own. */
function readTogether(): (file: string) => Promise<string | undefined> {
	let next:
		| { readonly files: string[]; readonly texts: Promise<ReadonlyMap<string, string>> }
		| undefined;
	return async (file) => {
		if (!next) {
			const files: string[] = [];
			const texts = yieldToEventLoop().then(() => {
				next = undefined;
				return readableTextFiles(files);
			});
			next = { files, texts };
		}
		next.files.push(file);
		return (await next.texts).get(file);
	};
}

const isAppFile = (file: string) => isAbsolute(file) && !file.includes('/node_modules/');

const importsOf = (modules: readonly string[]): string =>
	modules.map((module) => `import ${JSON.stringify(module)};`).join('\n');

/** The app's source files, and the files its own build starts from, which Vite leaves out once a scan entry is named. */
async function startsOf(client: Client): Promise<string[]> {
	const { root, build, input = build.rolldownOptions.input } = client.environment.config;
	const inputs = typeof input === 'string' ? [input] : Object.values(input ?? {});
	const [files, ...entries] = await Promise.all([
		listFiles(root, [
			...MARKLESS_SOURCE_ENDINGS.map((ending) => `/**/*${ending}`),
			`!/${build.outDir}/**`,
		]),
		...inputs.map((entry) => startFile(client, entry)),
	]);
	return [
		...entries.filter((entry) => entry !== undefined),
		...files.map((file) => join(root, file)),
	];
}

// `src/main.ts` names a file of the app here, not a package. An entry a plugin makes up is no file to scan.
async function startFile(
	{ context, environment }: Client,
	entry: string,
): Promise<string | undefined> {
	const { root } = environment.config;
	const found =
		(await context.resolve(join('/', entry))) ??
		(await context.resolve(entry, join(root, '*')));
	return found?.id;
}

function envDirOf({ config }: DevEnvironment): string | undefined {
	return config.envDir === false ? undefined : normalize(config.envDir);
}

function isBare(specifier: string): boolean {
	return !specifier.startsWith('.') && !specifier.startsWith('\0') && !isAbsolute(specifier);
}
