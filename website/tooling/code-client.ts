// The browser half of <Code>. The editor session is its own entry chunk, reached through
// a URL the bundler cannot follow, so a page with a block preloads none of it. The result
// runs in /_code-frame.html and compiles in the one Web Worker the session starts, where the
// bundler's Node-only imports are swapped for in-memory stand-ins.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import type { Plugin } from 'vite';
import type { CodePrefetchManifest } from '../components/docs/code/prefetch.ts';
import { codePrefetchManifest, type PrefetchBundle } from './code-prefetch.ts';
import { BRAND_FONT_FACES, brandFontMode, type BrandFontMode } from './brand-font.ts';
import { INK_PALETTE } from '../components/docs/code/ink-paths.ts';
import { asset } from '../site-base.ts';

const RUNTIME_SOURCES_SCRIPT = fileURLToPath(new URL('./code-runtime-sources.ts', import.meta.url));

// Its own process: the block compiles must not share module state with this build's bundler.
async function siteRuntimeSources(): Promise<Record<string, string[]>> {
	const { stdout } = await promisify(execFile)(
		process.execPath,
		['--experimental-transform-types', '--no-warnings', RUNTIME_SOURCES_SCRIPT],
		{ maxBuffer: 64 * 1024 * 1024 },
	);
	return JSON.parse(stdout) as Record<string, string[]>;
}

async function warmPackReader(): Promise<(code: string) => string[]> {
	const core = createRequire(createRequire(import.meta.url).resolve('@markless/core'));
	const preload = await import(pathToFileURL(core.resolve('@markless/bundler/preload')).href);
	return preload.warmEvaluatedImports;
}

/** The import map the bundler wrote into a built page. */
function importMapOf(html: string): Record<string, string> {
	const map = /<script type="?importmap"?>([\s\S]*?)<\/script>/.exec(html)?.[1];
	return map ? (JSON.parse(map) as { imports: Record<string, string> }).imports : {};
}

const CODE_DIR = fileURLToPath(new URL('../components/docs/code/', import.meta.url));
const FRAME_ENTRY = `${CODE_DIR}frame.ts`;
const FRAME_RUNTIME = `${CODE_DIR}frame-runtime.ts`;
// Each is its own entry chunk the page reaches only through the URL its virtual module exports.
const BROWSER_ENTRIES: Readonly<Record<string, { readonly file: string; readonly name: string }>> = {
	'virtual:code-session-url': { file: `${CODE_DIR}session.ts`, name: 'code-session' },
	'virtual:code-live-url': {
		file: fileURLToPath(new URL('../components/docs/playground/live.ts', import.meta.url)),
		name: 'code-live',
	},
};
/** Loaded only at a press, so without a scan at start the dev server finds their packages then, prepares them and reloads the page. */
const PRESS_ENTRIES = [
	...Object.values(BROWSER_ENTRIES).map(({ file }) => file),
	`${CODE_DIR}compile-worker.ts`,
	fileURLToPath(new URL('../components/docs/sound.ts', import.meta.url)),
];
/** The server render reads the prefetch lists from this module; the browser gets empty lists. */
export const CODE_PREFETCH_MODULE = 'virtual:code-prefetch';
/** Where the browser build writes the lists, in its output dir; the server build, which follows it, reads them from there. */
export const CODE_PREFETCH_FILE = '_code-prefetch.json';
const EMPTY_MANIFEST: CodePrefetchManifest = { session: [], live: [], cache: [], blocks: {} };
const FONT_DIR = fileURLToPath(new URL('../styles/fonts/', import.meta.url));
const BODY_FONT = 'ShantellSans-latin-variable.woff2';
const CODE_FONT = 'Recursive-upright-300-800.woff2';
type FrameFonts = Readonly<Record<string, string>>;

function frameFontFiles(mode: BrandFontMode): readonly string[] {
	const brand = mode === 'brand' ? BRAND_FONT_FACES.map(({ woff2 }) => woff2) : [];
	return [BODY_FONT, ...brand, CODE_FONT];
}

function frameFontFaces(fonts: FrameFonts): string {
	const face = (family: string, weight: string, url: string | undefined) =>
		`@font-face{font-family:'${family}';font-weight:${weight};font-display:swap;src:url('${url}') format('woff2')}`;
	const brand = BRAND_FONT_FACES.every(({ woff2 }) => fonts[woff2])
		? BRAND_FONT_FACES.map(({ weight, woff2 }) => face('Joy Elia', weight, fonts[woff2]))
		: [face('Joy Elia', '400 700', fonts[BODY_FONT])];
	return [face('Shantell Sans', '400 700', fonts[BODY_FONT]), ...brand, face('Recursive', '300 800', fonts[CODE_FONT])].join('');
}

const BUNDLER_SWAPS: Readonly<Record<string, string>> = {
	'node:fs': `${CODE_DIR}source-fs.ts`,
	'node:fs/promises': `${CODE_DIR}source-fs.ts`,
	'node:url': `${CODE_DIR}bundler-shims.ts`,
	vite: `${CODE_DIR}bundler-shims.ts`,
	'vite/module-runner': `${CODE_DIR}bundler-shims.ts`,
	'rolldown/experimental': `${CODE_DIR}oxc-transform.ts`,
	'rolldown/utils': `${CODE_DIR}oxc-transform.ts`,
};

// Every source the swap answers; any other import never leaves rolldown.
const BUNDLER_SWAP_SOURCE = new RegExp(
	`^(?:${[...Object.keys(BUNDLER_SWAPS), 'node:path']
		.map((source) => source.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'))
		.join('|')})$|(?:^|/)event-loop\\.ts$`,
);

// The playground compiles for the browser only, so the bundler never builds a server page's inline scripts there.
const BUNDLER_INLINE_RESUMER = fileURLToPath(
	new URL('../../packages/bundler/src/inline-resumer.ts', import.meta.url),
);
const PLAYGROUND_INLINE_RESUMER = `const serverOnly = async () => {
	throw new Error('A Code block compiles for the browser and builds no inline resumer.');
};
export const compileInlineResumerSources = serverOnly;
export const compilePrerenderInlineResumerSources = serverOnly;
`;

/** The file the frame is served as, under the site's base path. */
export const CODE_FRAME_FILE = '_code-frame.html';

/** The frame page: an empty stage and the script that fills it. */
export function codeFrameHtml(
	script: string,
	fonts: FrameFonts,
	preloads: readonly string[] = [],
): string {
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Code result</title>
<style>${frameFontFaces(fonts)}html{background:transparent;color-scheme:light;overflow:clip;-webkit-tap-highlight-color:transparent}html.dark{color-scheme:dark}body{margin:0;color:CanvasText;font-family:system-ui,sans-serif}</style>
<link rel="stylesheet" href="${asset(INK_PALETTE)}">
${preloads.map((href) => `<link rel="modulepreload" href="${href}">`).join('\n')}
<script type="module" src="${script}"></script>
</head>
<body class="code-stage" data-code-frame></body>
</html>
`;
}

function frameFonts(files: readonly string[], url: (font: string) => string): FrameFonts {
	return Object.fromEntries(files.map((font) => [font, url(font)]));
}

/** The in-browser compiler never passes native collectors, so their call sites in the analyzer fold away from its build. */
export const COMPILE_WORKER_DEFINE: Readonly<Record<string, string>> = { __MARKLESS_NATIVE_FACTS__: 'false' };

/** Answers the bundler's Node-only imports with in-memory stand-ins, for the worker only. */
export function codeCompilerSwaps(): Plugin {
	return {
		name: 'compiled-website:code-compiler-swaps',
		enforce: 'pre',
		resolveId: {
			filter: { id: BUNDLER_SWAP_SOURCE },
			async handler(source, importer) {
				if (this.environment?.config.consumer === 'server' || !importer) return null;
				if (!importer.includes('/packages/bundler/src/')) return null;
				// The bundler's hooks run in the worker over an in-memory copy of the block's source.
				if (source === 'node:path')
					return (await this.resolve('pathe', importer, { skipSelf: true }))?.id ?? null;
				if (/(?:^|\/)event-loop\.ts$/.test(source)) return `${CODE_DIR}bundler-shims.ts`;
				return BUNDLER_SWAPS[source] ?? null;
			},
		},
		load: {
			filter: { id: new RegExp(`^${BUNDLER_INLINE_RESUMER.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`) },
			handler() {
				return this.environment?.config.consumer === 'server' ? null : PLAYGROUND_INLINE_RESUMER;
			},
		},
	};
}

const TSUI_YUKU_ENTRY = createRequire(import.meta.url).resolve('@markless/yuku');
const YUKU_ENTRY = createRequire(TSUI_YUKU_ENTRY).resolve('yuku');
const TSUI_PARSER_FILE = createRequire(import.meta.url).resolve('@markless/yuku/yuku-tsui.wasm');
const PARSER_WASM = `${CODE_DIR}parser-wasm.ts`;
const PARSER_URL_MODULE = 'virtual:code-parser-url';
const PARSER_IDS: Readonly<Record<string, string>> = {
	'#wasm': '\0markless:yuku-wasm',
	'#core': '\0markless:tsui-core',
	[PARSER_URL_MODULE]: `\0${PARSER_URL_MODULE}`,
};
const PARSER_MODULES: Readonly<Record<string, (url: string) => string>> = {
	'\0markless:yuku-wasm': () => `export { parserModule as default } from ${JSON.stringify(PARSER_WASM)};\n`,
	'\0markless:tsui-core': () =>
		`import { Core } from ${JSON.stringify(YUKU_ENTRY)};\nimport { parserModule } from ${JSON.stringify(PARSER_WASM)};\nexport const dialect = new Core({ wasm: parserModule });\n`,
	[`\0${PARSER_URL_MODULE}`]: (url) => `export default ${JSON.stringify(url)};\n`,
};

/** The TSUI parser binary as the site ships it: its own hashed file, which both playground workers download. */
export function tsuiParserAsset(assetsDir: string): { readonly fileName: string; readonly source: Uint8Array } {
	const source = readFileSync(TSUI_PARSER_FILE);
	const hash = createHash('sha256').update(source).digest('base64url').slice(0, 8);
	return { fileName: `${assetsDir}/yuku-tsui-${hash}.wasm`, source };
}

/**
 * The playground workers parse and print on the TSUI core alone, compiled from the binary at `parserUrl()`:
 * @markless/yuku's `#core` and yuku's `#wasm` both take that one module, so no base64 copy of any parser is built in.
 */
export function codeParserCore(parserUrl: () => string): Plugin {
	return {
		name: 'compiled-website:code-parser-core',
		enforce: 'pre',
		resolveId: {
			filter: { id: /^(?:#wasm|#core|virtual:code-parser-url)$/ },
			handler(source, importer) {
				if (this.environment?.config.consumer === 'server') return null;
				if (source === '#wasm' && importer !== YUKU_ENTRY) return null;
				if (source === '#core' && importer !== TSUI_YUKU_ENTRY) return null;
				return PARSER_IDS[source] ?? null;
			},
		},
		load: {
			filter: { id: /^\0(?:markless:yuku-wasm|markless:tsui-core|virtual:code-parser-url)$/ },
			handler(id) {
				return PARSER_MODULES[id]?.(parserUrl()) ?? null;
			},
		},
	};
}

/** The dev server has no bundle to list, so dev prefetches the entries it serves unbundled. */
function devPrefetchManifest(base: string): CodePrefetchManifest {
	const url = (name: string) => `${base}@fs${BROWSER_ENTRIES[name]!.file}`;
	return {
		session: [url('virtual:code-session-url')],
		live: [url('virtual:code-live-url')],
		cache: [`${base}${CODE_FRAME_FILE}`],
		blocks: {},
	};
}

export function codeClient(): Plugin[] {
	let base = '/';
	let command = 'serve';
	let frameRef = '';
	const fontFiles = frameFontFiles(brandFontMode(FONT_DIR));
	const fontRefs = new Map<string, string>();
	let runtimeSources: Promise<Record<string, string[]>> | undefined;
	const entryRefs = new Map<string, string>();
	let clientOutDir = '';
	let assetsDir = 'assets';
	let parserFile = '';
	const parserUrl = () => {
		if (!parserFile) throw new Error('A playground worker is built before the browser build emitted the TSUI parser binary');
		return `${base}${parserFile}`;
	};
	return [
		codeCompilerSwaps(),
		{
			name: 'compiled-website:code-frame',
			config() {
				return {
					define: COMPILE_WORKER_DEFINE,
					optimizeDeps: { entries: PRESS_ENTRIES },
					worker: { format: 'es' as const, plugins: () => [codeCompilerSwaps(), codeParserCore(parserUrl)] },
				};
			},
			configResolved(config) {
				base = config.base;
				command = config.command;
				assetsDir = config.environments?.client?.build?.assetsDir ?? config.build.assetsDir ?? assetsDir;
				// Each environment resolves its own config; the browser's output dir is the same in every one.
				const client = config.environments?.client?.build?.outDir ?? config.build.outDir;
				clientOutDir = isAbsolute(client) ? client : join(config.root, client);
			},
			configureServer(server) {
				server.middlewares.use((req, res, next) => {
					const path = (req.url ?? '').split('?', 1)[0];
					if (path !== `${base}${CODE_FRAME_FILE}`) return next();
					res.setHeader('content-type', 'text/html; charset=utf-8');
					res.end(
						codeFrameHtml(
							`${base}@fs${FRAME_ENTRY}`,
							frameFonts(fontFiles, (font) => `${base}@fs${FONT_DIR}${font}`),
						),
					);
				});
			},
			buildStart() {
				if (
					this.environment?.name !== 'client' ||
					this.environment.config.command !== 'build'
				)
					return;
				runtimeSources = siteRuntimeSources();
				runtimeSources.catch(() => {});
				frameRef = this.emitFile({ type: 'chunk', id: FRAME_ENTRY, name: 'code-frame' });
				const parser = tsuiParserAsset(assetsDir);
				parserFile = parser.fileName;
				this.emitFile({ type: 'asset', fileName: parser.fileName, source: parser.source });
				for (const font of fontFiles)
					fontRefs.set(
						font,
						this.emitFile({ type: 'asset', name: font, source: readFileSync(`${FONT_DIR}${font}`) }),
					);
				for (const [url, entry] of Object.entries(BROWSER_ENTRIES))
					entryRefs.set(url, this.emitFile({ type: 'chunk', id: entry.file, name: entry.name }));
			},
			resolveId: {
				filter: { id: /^virtual:code-/ },
				handler(source) {
					return Object.hasOwn(BROWSER_ENTRIES, source) || source === CODE_PREFETCH_MODULE || source === PARSER_URL_MODULE
						? `\0${source}`
						: null;
				},
			},
			load: {
				filter: { id: /^\0virtual:code-/ },
				handler(id) {
					const url = id.startsWith('\0') ? id.slice(1) : '';
					// Outside a worker build (the dev server, tests) the parser ships inside the worker.
					if (url === PARSER_URL_MODULE) return 'export default "";';
					if (url === CODE_PREFETCH_MODULE) {
						if (this.environment?.config.consumer !== 'server') return `export default ${JSON.stringify(EMPTY_MANIFEST)};`;
						if (command !== 'build') return `export default ${JSON.stringify(devPrefetchManifest(base))};`;
						const listed = join(clientOutDir, CODE_PREFETCH_FILE);
						if (!existsSync(listed))
							throw new Error(`${CODE_PREFETCH_MODULE} is read before the browser build has listed what the blocks load (${listed} is missing)`);
						return `export default ${readFileSync(listed, 'utf8')};`;
					}
					const entry = Object.hasOwn(BROWSER_ENTRIES, url) ? BROWSER_ENTRIES[url] : undefined;
					if (!entry) return null;
					if (this.environment?.config.consumer === 'server') return 'export default "";';
					const ref = entryRefs.get(url);
					if (ref) return `export default import.meta.ROLLUP_FILE_URL_${ref};`;
					return `export default ${JSON.stringify(`${base}@fs${entry.file}`)};`;
				},
			},
			// A quoted relative path lets the bundler name the chunk through the import map, so a rename re-fetches only it.
			resolveFileUrl({ referenceId, relativePath }) {
				if (![...entryRefs.values()].includes(referenceId)) return null;
				return JSON.stringify(relativePath.startsWith('.') ? relativePath : `./${relativePath}`);
			},
			generateBundle(_options, bundle) {
				if (!frameRef || this.environment?.name !== 'client') return;
				const script = this.getFileName(frameRef);
				const chunk = bundle[script];
				const imports = chunk?.type === 'chunk' ? chunk.imports : [];
				this.emitFile({
					type: 'asset',
					fileName: CODE_FRAME_FILE,
					source: codeFrameHtml(
						`${base}${script}`,
						frameFonts(fontFiles, (font) => `${base}${this.getFileName(fontRefs.get(font)!)}`),
						imports.map((file) => `${base}${file}`),
					),
				});
			},
			// The bundler gives every .html asset the import map the frame's chunks need, and also a
			// modulepreload for every chunk of the site; the frame keeps the map and its own preloads.
			writeBundle: {
				order: 'post',
				async handler(options, bundle) {
					if (!frameRef || this.environment?.name !== 'client' || !options.dir) return;
					const dir = options.dir;
					const file = join(dir, CODE_FRAME_FILE);
					const frameHtml = readFileSync(file, 'utf8');
					writeFileSync(file, dropSitePreloads(frameHtml));
					const manifest = codePrefetchManifest(bundle as unknown as PrefetchBundle, {
						base,
						sessionEntry: BROWSER_ENTRIES['virtual:code-session-url']!.file,
						liveEntry: BROWSER_ENTRIES['virtual:code-live-url']!.file,
						frameEntry: FRAME_ENTRY,
						runtimeTable: FRAME_RUNTIME,
						frameFile: `${base}${CODE_FRAME_FILE}`,
						blocks: await runtimeSources!,
						workerAssets: parserFile ? [parserFile] : [],
						warmImports: await warmPackReader(),
						importMap: importMapOf(frameHtml),
					});
					const listed = [manifest.session, manifest.live, manifest.cache, ...Object.values(manifest.blocks)].flat();
					const missing = listed.filter((url) => !existsSync(join(dir, url.slice(base.length))));
					if (missing.length) throw new Error(`${CODE_PREFETCH_FILE} names files the build did not write: ${missing.join(', ')}`);
					writeFileSync(join(dir, CODE_PREFETCH_FILE), JSON.stringify(manifest));
				},
			},
		},
	];
}

/** Removes the bundler's unquoted `<link rel=modulepreload ...>` tags; the frame's own are quoted. */
export function dropSitePreloads(html: string): string {
	return html.replace(/<link rel=modulepreload [^>]*>/g, '');
}
