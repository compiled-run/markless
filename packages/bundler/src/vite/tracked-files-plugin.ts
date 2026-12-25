import { isAbsolute, join, relative } from 'pathe';
import { withoutLeadingSlash } from 'ufo';
import type { Environment, Plugin, ResolvedConfig } from 'vite';
import { marklessRuntimeSpecifierId } from '../build/delegate-loader.ts';
import { fileAnnouncementSource, isBinaryFileType } from '../build/tracked-files.ts';
import { defaultExportText } from '../module-sources.ts';

/** Whether Vite loaded a module as one of its asset types (its own record on the module). */
export function isViteAssetModule(meta: Readonly<Record<string, unknown>> | undefined): boolean {
	return meta?.['vite:asset'] === true;
}

// What a build or a plugin compiles from source text; anything else without a known type is read once to tell.
const SOURCE_TYPES = /\.(?:[cm]?[jt]sx?|tsrx|mdx?|json5?|css|scss|sass|less|styl|stylus|pcss|postcss|sss|html?|vue|svelte|astro|wasm)$/i;

type TextReader = {
	readonly environment: Environment;
	load(input: { readonly id: string }): Promise<{ readonly code: string | null }>;
};

/** Whether a file of a type nobody named is text, by the string Vite reads from it. */
async function isText(context: TextReader, file: string): Promise<boolean> {
	const request = `${file}?raw`;
	const { environment } = context;
	// In dev `this.load` has no code to give; the environment's own load does.
	const loading =
		environment.mode === 'dev' ? environment.pluginContainer.load(request) : context.load({ id: request });
	const loaded = await loading.catch(() => null);
	const code = typeof loaded === 'string' ? loaded : loaded?.code;
	// A byte that is no text reads as the replacement character.
	const text = typeof code === 'string' ? defaultExportText(code) : undefined;
	return text === undefined || !/[\0\uFFFD]/.test(text);
}

/**
 * An imported file whose type Vite does not know (a model, a binary data file) becomes a file module when no plugin
 * loads it and its bytes are not text: its value is the URL of the file under build/assets/, named by its content.
 * Vite's own asset types and `?url` requests stay Vite's.
 */
export function fileModulesPlugins(): Plugin[] {
	let config: ResolvedConfig;
	const files = new Set<string>();
	let fetchAheadModule: string | undefined;

	return [
		{
			name: 'markless:file-modules',
			enforce: 'pre',
			configResolved(resolved) {
				config = resolved;
			},
			// A root path names a file in public/ when no module answers it; the file is tracked like any other.
			resolveId: {
				order: 'post',
				async handler(source) {
					const { publicDir } = config;
					// The lookup below comes back here, already inside public/.
					if (!source.startsWith('/') || !publicDir || source.startsWith(`${publicDir}/`)) return null;
					const [path, query] = source.split('?');
					const file = join(publicDir, withoutLeadingSlash(path!));
					const found = await this.resolve(file, undefined, { skipSelf: true });
					return found?.id === file ? `${file}${query ? `?${query}` : ''}` : null;
				},
			},
			// A file Vite loads as an asset keeps Vite's name, the one CSS url() gets too; it only learns to fetch itself.
			transform: {
				order: 'post',
				handler(code, id) {
					if (config.command !== 'build' || this.environment.config.consumer !== 'client') return null;
					if (!isViteAssetModule(this.getModuleInfo(id)?.meta)) return null;
					fetchAheadModule ??= marklessRuntimeSpecifierId('@markless/web/fns/fetch-ahead');
					const announcement = fetchAheadModule && fileAnnouncementSource(id, fetchAheadModule);
					return announcement ? { code: `${code}\n${announcement}`, map: null, moduleSideEffects: true } : null;
				},
			},
			outputOptions(output) {
				const { assetFileNames } = output;
				return {
					...output,
					assetFileNames: (asset) =>
						asset.originalFileNames.some((file) => files.has(file))
							? 'build/assets/[name]-[hash:10][extname]'
							: typeof assetFileNames === 'function'
								? assetFileNames(asset)
								: (assetFileNames ?? 'assets/[name]-[hash][extname]'),
				};
			},
		},
		{
			name: 'markless:binary-file-modules',
			// Last: only a module no other plugin loaded, and only when its bytes are not text.
			load: {
				order: 'post',
				async handler(id) {
					if (id.startsWith('\0') || id.includes('?') || !isAbsolute(id)) return null;
					if (SOURCE_TYPES.test(id)) return null;
					if (!isBinaryFileType(id) && (await isText(this, id))) return null;
					files.add(relative(this.environment.config.root, id));
					// Vite emits the file itself, so its bytes never pass through a string or this plugin.
					const request = config.command === 'build' ? '?url&no-inline' : '?url';
					return `export { default } from ${JSON.stringify(`${id}${request}`)};\n`;
				},
			},
		},
	];
}
