import { createHash } from 'node:crypto';
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs';
import { createRequire, findPackageJSON } from 'node:module';
import { availableParallelism } from 'node:os';
import { fontFaceSources, type NativeScriptEngine } from '@markless/compiler/native';
import { isMarklessSourceFile, MARKLESS_SOURCE_ENDINGS, withoutMarklessEnding } from '@markless/compiler/source-files';
import { pathToFileURL } from 'node:url';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { createServer, loadConfigFromFile, type ViteDevServer } from 'vite';
import { APP_SERVER_PORT, readsTestLabels, type LadderRung } from '../../proofs/ladder.ts';
import {
	appStyleFonts,
	nativeAppStyle,
	nativeAppStyleFiles,
	nativeAppStyleSize,
	readDragonStyleExport,
	type DragonStyleExport,
	type StyleFont,
} from '../style/app.ts';
import {
	compileNativeApp,
	compileNativeComponent,
	type NativeAppBuild,
	type NativeBuild,
	type NativeStylesheet,
	type ReadStylesheet,
} from '../compile.ts';
import type { DeviceAppConfig, DeviceManifest } from '../permissions.ts';
import { pageScrollDiagnostics } from '../page/page-scroll.ts';
import { dragonDir, dragonPlanScans, dragonStyleExport, type StylePlan } from '../style/export.ts';
import type { NativeImage, NativeImageManifest } from '../page/images.ts';
import { nativeStyleInput, nativeStyleInputAt, type NativeStyleInput } from '../style/input.ts';
import { readProofExpected } from './checks/expected.ts';
import { marklessFileIn } from './markless-file.ts';
import {
	PROOF_FONTS_FOLDER,
	PROOF_IMAGES_FOLDER,
	PROOF_IMAGES_PATH,
	PROOF_PAYLOAD_PATH,
	PROOF_PLATFORMS,
	PROOF_STYLE_PATH,
	PROOF_STYLE_ROUTES_FOLDER,
	PROOF_TEST_LABELS_PATH,
	type ProofPlatform,
} from './proof-app.ts';

/** Files a shell carries for one rung, by path inside the iOS bundle or the APK's assets. */
export type ProofAssets = ReadonlyMap<string, Uint8Array>;

export type ProofRung = {
	readonly name: string;
	readonly dir: string;
	readonly flowPath: string;
	readonly flow: string;
	readonly expected: LadderRung;
	readonly app: AppConfig;
	/** Each phone's own build: a `platform` check keeps a different arm on each. */
	readonly assets: Readonly<Record<ProofPlatform, ProofAssets>>;
	/** Beside each phone's build, never installed: by route file, its interaction levels' `matches`, which the held check reads. */
	readonly matches: Readonly<Record<ProofPlatform, ProofAssets>>;
	/** The Info.plist and AndroidManifest.xml entries the build derived from the device features the rung uses. */
	readonly manifest: DeviceManifest;
};

/** The app config, one per app, in an app rung folder or beside the rung folders of a ladder: `{ "device": { "usage": { "<feature>": "<text>" } } }`. */
const APP_CONFIG = 'app.json';

/** The config of the app a rung folder is (its own app.json) or belongs to (one beside it); empty when the app has none. */
export function readAppConfig(rungDir: string): AppConfig {
	const file = [join(rungDir, APP_CONFIG), join(dirname(rungDir), APP_CONFIG)].find((path) =>
		existsSync(path),
	);
	return file ? (JSON.parse(readFileSync(file, 'utf8')) as AppConfig) : {};
}

export type AppConfig = {
	readonly device?: DeviceAppConfig;
	readonly origin?: string;
	/** `false` for an app that draws its own header: the phones show no system navigation bar, as the web shows none. */
	readonly navigationBar?: boolean;
	/** The Mac build's window: `titlebar: "hiddenInset"` for content that reaches the window's top under the window buttons. */
	readonly mac?: { readonly titlebar?: 'hiddenInset' };
};

const COMPONENT_NAME = 'App';
const repoRoot = resolve(import.meta.dirname, '..', '..', '..', '..');

/** Reads a module a rung imports by relative path (`./Stepper.tsui`), so the build can lower its components in place. */
export function readRelativeModule(specifier: string, importer: string) {
	const file = resolve(repoRoot, dirname(importer), specifier);
	return existsSync(file)
		? { filename: relative(repoRoot, file), source: readFileSync(file, 'utf8') }
		: undefined;
}
/** Every page file under `<dir>/pages`, as the router names them (`pages/orders/[id].tsui`). */
function pageFiles(dir: string, under = 'pages'): string[] {
	return readdirSync(join(dir, under), { withFileTypes: true }).flatMap((entry) =>
		entry.isDirectory()
			? pageFiles(dir, join(under, entry.name))
			: isMarklessSourceFile(entry.name)
				? [join(under, entry.name)]
				: [],
	);
}

/** Reads a stylesheet a module imports for its effect (`../styles/app.css`), as the web build would ship it. */
export function readRelativeStylesheet(specifier: string, importer: string) {
	const file = resolve(repoRoot, dirname(importer), specifier);
	return existsSync(file)
		? { file: relative(repoRoot, file), cssText: readFileSync(file, 'utf8') }
		: undefined;
}

/** The file under `folder` at a root-relative href (`/fonts/a.woff2`), when there is one. */
function fileAt(folder: string, href: string): string | undefined {
	if (!href.startsWith('/') || href.startsWith('//')) return undefined;
	const path = decodeURIComponent(new URL(href, 'https://markless.invalid').pathname);
	const file = resolve(folder, `.${path}`);
	return file.startsWith(`${folder}/`) && existsSync(file) && statSync(file).isFile()
		? file
		: undefined;
}

/** A file an app serves at a path (`/static/y18.gif`): the file in its public folder, as Vite serves it. */
export function servedFileReader(appRoot: string) {
	const publicDir = resolve(appRoot, 'public');
	return (href: string) => {
		const file = fileAt(publicDir, href);
		return file === undefined
			? undefined
			: { file: relative(repoRoot, file), bytes: new Uint8Array(readFileSync(file)) };
	};
}

/**
 * The file an app serves at each root-relative `@font-face` url of a stylesheet: from its public folder, else from its
 * root, as Vite resolves a stylesheet's root-relative url.
 */
function withServedFonts(appRoot: string, sheet: NativeStylesheet): NativeStylesheet {
	const served: Record<string, string> = {};
	for (const url of fontFaceSources(sheet.cssText)) {
		const file = fileAt(resolve(appRoot, 'public'), url) ?? fileAt(resolve(appRoot), url);
		if (file) served[url] = relative(repoRoot, file);
	}
	return Object.keys(served).length > 0 ? { ...sheet, served } : sheet;
}

/**
 * Reads the stylesheets an app imports as its web build ships them: with a Vite config, after its plugins (Tailwind's,
 * say) have run, from a dev server `close` stops; without one, as written.
 */
export function appStylesheetReader(appRoot: string): {
	readonly read: ReadStylesheet;
	readonly close: () => Promise<void>;
} {
	let server: Promise<ViteDevServer | undefined> | undefined;
	const started = () =>
		(server ??= loadConfigFromFile(
			{ command: 'serve', mode: 'development' },
			undefined,
			appRoot,
			'silent',
		).then((config) =>
			config
				? createServer({
						root: appRoot,
						configFile: config.path,
						logLevel: 'silent',
						appType: 'custom',
						server: { middlewareMode: true, hmr: false, ws: false, watch: null },
					})
				: undefined,
		));
	return {
		read: async (specifier, importer) => {
			const sheet = readRelativeStylesheet(specifier, importer);
			const vite = sheet && (await started());
			if (!sheet || !vite) return sheet && withServedFonts(appRoot, sheet);
			const file = resolve(repoRoot, sheet.file);
			const url = file.startsWith(`${resolve(appRoot)}/`)
				? `/${relative(appRoot, file).split(sep).join('/')}`
				: `/@fs${file}`;
			const shipped = await vite.environments.client.transformRequest(`${url}?direct`);
			if (!shipped) throw new Error(`${sheet.file}: the app's Vite build gave no CSS for it`);
			return withServedFonts(appRoot, { file: sheet.file, cssText: shipped.code });
		},
		close: async () => {
			await (await server)?.close();
		},
	};
}

/** The path of every file in an app's public folder, as Vite serves it (`/images/lamp.svg`). */
export function servedFiles(appRoot: string) {
	const publicDir = resolve(appRoot, 'public');
	return () =>
		existsSync(publicDir)
			? readdirSync(publicDir, { recursive: true, withFileTypes: true })
					.filter((entry) => entry.isFile())
					.map((entry) => `/${relative(publicDir, join(entry.parentPath, entry.name)).split(sep).join('/')}`)
					.sort()
			: [];
}

/** A stylesheet an app serves at a path (`/static/news.css`): the file in its public folder, as Vite serves it. */
export function servedReader(appRoot: string) {
	const read = servedFileReader(appRoot);
	return (href: string) => {
		const served = read(href);
		return served && { file: served.file, cssText: new TextDecoder().decode(served.bytes) };
	};
}

/** A file a module imports as an asset, beside the importer (`import logo from './logo.png'`). */
export function assetReader(specifier: string, importer: string) {
	if (!specifier.startsWith('.')) return undefined;
	const file = resolve(repoRoot, dirname(importer), specifier);
	return existsSync(file) && statSync(file).isFile()
		? { file: relative(repoRoot, file), bytes: new Uint8Array(readFileSync(file)) }
		: undefined;
}

/** The app's packaged images: each file under `markless-images/`, and the manifest of src to file and natural size. */
function imageAssets(images: ReadonlyArray<NativeImage>): Array<[string, Uint8Array]> {
	if (images.length === 0) return [];
	const manifest: Record<string, NativeImageManifest[string]> = {};
	const files: Array<[string, Uint8Array]> = [];
	for (const image of images) {
		const size =
			image.width !== undefined && image.height !== undefined
				? { width: image.width, height: image.height }
				: {};
		// An SVG file travels as its compiled drawing; the phone never reads SVG.
		if (image.drawing) {
			manifest[image.src] = { ...size, drawing: image.drawing };
			continue;
		}
		const file = `${PROOF_IMAGES_FOLDER}/${createHash('sha256').update(image.bytes).digest('hex')}.${image.format}`;
		manifest[image.src] = {
			file,
			...size,
			...(image.orientation && { orientation: image.orientation }),
		};
		if (!files.some(([path]) => path === file)) files.push([file, image.bytes]);
	}
	return [
		[PROOF_IMAGES_PATH, new TextEncoder().encode(`${JSON.stringify(manifest)}\n`)],
		...files,
	];
}

/** Compiles a navigation rung's app: every page under `pages/`, with repo-relative filenames as for one-screen rungs. */
export async function compileRungApp(
	dir: string,
	options: {
		readonly target?: ProofPlatform;
		readonly device?: DeviceAppConfig;
		/** Keep the pages that build when others refuse (a rung's `refusedPages`). */
		readonly partial?: boolean;
		readonly origin?: string;
		readonly navigationBar?: boolean;
		readonly titlebar?: 'hiddenInset';
		readonly scriptEngine?: NativeScriptEngine;
	} = {},
) {
	// Its stylesheet imports reach every page.
	const document = marklessFileIn(dir, 'document');
	const stylesheets = appStylesheetReader(dir);
	try {
		return await compileNativeApp({
			...options,
			pages: pageFiles(dir).map((page) => ({
				page,
				filename: relative(repoRoot, join(dir, page)),
				source: readFileSync(join(dir, page), 'utf8'),
			})),
			...(document !== undefined
				? {
						document: {
							filename: relative(repoRoot, document),
							source: readFileSync(document, 'utf8'),
						},
					}
				: {}),
			readModule: readWorkspaceModule,
			readStylesheet: stylesheets.read,
			readServedStylesheet: servedReader(dir),
			readServedFile: servedFileReader(dir),
			listServedFiles: servedFiles(dir),
			readAsset: assetReader,
		});
	} finally {
		await stylesheets.close();
	}
}

/**
 * Reads a module a rung imports, relative (`./Stepper.tsui`) or from a workspace package (`@markless/ui`), resolved as
 * Node resolves it from the importing file, so the build can lower the components it exports.
 */
export function readWorkspaceModule(specifier: string, importer: string) {
	if (specifier.startsWith('.')) return readRelativeModule(specifier, importer);
	const file = resolvePackageModule(specifier, resolve(repoRoot, importer));
	return file === undefined
		? undefined
		: { filename: relative(repoRoot, file), source: readFileSync(file, 'utf8') };
}

/** The ES module conditions a phone's script loads a package by, in the order a bundler for the browser tries them. */
const IMPORT_CONDITIONS = ['import', 'module', 'browser', 'default'];

/**
 * A package specifier resolved as an ES module import from `importer` (a phone's script loads ES modules, so a package's
 * `import` build, not its `require` one), else as Node's `require` resolves it.
 */
export function resolvePackageModule(specifier: string, importer: string): string | undefined {
	const manifestPath = (() => {
		try {
			return findPackageJSON(specifier, pathToFileURL(importer));
		} catch {
			return undefined;
		}
	})();
	if (manifestPath) {
		const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
			readonly name?: string;
			readonly exports?: unknown;
			readonly module?: string;
		};
		const subpath =
			manifest.name && specifier.startsWith(`${manifest.name}/`)
				? `.${specifier.slice(manifest.name.length)}`
				: '.';
		const pick = (entry: unknown): string | undefined => {
			if (typeof entry === 'string') return entry;
			if (entry && typeof entry === 'object' && !Array.isArray(entry))
				for (const condition of IMPORT_CONDITIONS) {
					const found = pick((entry as Record<string, unknown>)[condition]);
					if (found) return found;
				}
			return undefined;
		};
		const exportsField = manifest.exports;
		const exported =
			exportsField &&
			typeof exportsField === 'object' &&
			!Array.isArray(exportsField) &&
			Object.keys(exportsField).some((key) => key.startsWith('.'))
				? pick((exportsField as Record<string, unknown>)[subpath])
				: subpath === '.'
					? pick(exportsField)
					: undefined;
		const target = exported ?? (subpath === '.' ? manifest.module : undefined);
		// Real paths, as `require.resolve` answers: a workspace package is named by its folder, not a node_modules link.
		if (target) return realpathSync(resolve(dirname(manifestPath), target));
	}
	try {
		return createRequire(importer).resolve(specifier);
	} catch {
		return undefined;
	}
}
/** A hand-made payload, only for the harness's own fixture rungs that prove the machinery without the compiler. */
const HAND_MADE_PAYLOAD = 'payload.json';
/** Written here for Dragon, which turns it into the style export at proof time (DRAGON_DIR, `../style/export.ts`). */
const STYLE_INPUT = 'native-style-input.json';

type StyleExportFonts = { readonly fonts?: ReadonlyArray<StyleFont> };

/** Writes a style input for Dragon, each font file relative to it; a font file the CSS names that is not there is a build error. */
function writeStyleInput(file: string, input: NativeStyleInput, name: string): void {
	mkdirSync(dirname(file), { recursive: true });
	const at = nativeStyleInputAt(input, (font) => {
		const path = resolve(repoRoot, font);
		if (!existsSync(path))
			throw new Error(
				`${name}: the stylesheets name the font file ${font}, which is not there`,
			);
		return relative(dirname(file), path);
	});
	writeFileSync(file, `${JSON.stringify(at, null, '\t')}\n`);
}

/** Dragon's export for one style input file, or the rung's refusal naming Dragon's reasons. */
async function styleExport(inputPath: string, name: string, plan: StylePlan = false): Promise<Uint8Array> {
	try {
		return await dragonStyleExport(inputPath, dragonDir(), plan);
	} catch (error) {
		throw new Error(
			`${name}: the component has styles, and its style export could not be made: ${(error as Error).message}`,
		);
	}
}

/** Written beside an app rung's style inputs: the app style's size against the per-page exports it replaces. */
const STYLE_SIZE = 'style-size.json';
/** An app rung's style inputs, one per styled page, at the page's path under `pages/`. */
const APP_STYLE_INPUTS = 'native-style-input';

/** Dragon exports at once: one Dragon process per export, each on one core. */
const styleExportWorkers = (): number =>
	Math.max(1, Number.parseInt(process.env.HEAVY_WORKERS ?? '', 10) || availableParallelism());

/** Each job's result in order, at most `workers` jobs running at once. */
async function inPool<T>(jobs: ReadonlyArray<() => Promise<T>>, workers: number): Promise<T[]> {
	const results: T[] = Array.from({ length: jobs.length });
	let next = 0;
	const run = async () => {
		while (next < jobs.length) {
			const at = next++;
			results[at] = await jobs[at]!();
		}
	};
	await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, run));
	return results;
}

/** One style export an app build asks Dragon for: the input file it writes, and whether the export carries a layout plan. */
export type AppStyleRequest = {
	readonly file: string;
	readonly input: NativeStyleInput;
	readonly plan: StylePlan;
};

/**
 * The exports an app build asks Dragon for one styled page, its inputs under `base` (the page's path without `.tsui`): the
 * page's own, laid out on the phone, then one per sheet and resting height (`index.sheet0-0.5.json`). `mac`: the plans reach a
 * Mac window instead of a phone.
 */
export function appStyleRequests(
	base: string,
	{ input, sheets }: NativeAppBuild['styleInputs'][number],
	mac = false,
): {
	readonly page: AppStyleRequest;
	readonly sheets: ReadonlyArray<AppStyleRequest & { readonly node: string; readonly snapPoint: number }>;
} {
	const sheetNodes = [...new Set(sheets.map((sheet) => sheet.node))];
	return {
		page: { file: `${base}.json`, input, plan: mac ? 'mac' : true },
		sheets: sheets.map((sheet) => ({
			node: sheet.node,
			snapPoint: sheet.snapPoint,
			file: `${base}.sheet${sheetNodes.indexOf(sheet.node)}-${sheet.snapPoint}.json`,
			input: sheet.input,
			// Only a sheet whose content holds a list is laid out on the phone: the others keep the build's boxes.
			plan: (sheet.input.repeats?.length ?? 0) > 0 && (mac ? 'mac' : true),
		})),
	};
}

/** Writes one request's style input and returns Dragon's export for it, or the refusal naming Dragon's reasons. */
export function appStyleExport(request: AppStyleRequest, name: string): Promise<Uint8Array> {
	writeStyleInput(request.file, request.input, name);
	return styleExport(request.file, name, request.plan);
}

/** Runs Dragon once per styled page, the pages at once, and joins the exports into the app's one style file. */
async function appStyle(dir: string, name: string, inputs: NativeAppBuild['styleInputs'], mac = false) {
	rmSync(join(dir, APP_STYLE_INPUTS), { recursive: true, force: true });
	const exportOf = (request: AppStyleRequest) => {
		const { file } = request;
		return async (): Promise<DragonStyleExport> => {
			const exported = readDragonStyleExport(await appStyleExport(request, name));
			// The inputs sit at different depths; the app style names an input's font file from the rung folder.
			return {
				...exported,
				fonts: exported.fonts.map((font) =>
					font.from === 'input'
						? { ...font, file: relative(dir, resolve(dirname(file), font.file)) }
						: font,
				),
			};
		};
	};
	const jobs: Array<() => Promise<DragonStyleExport>> = [];
	const planned = inputs.map((styled) => {
		const base = join(dir, APP_STYLE_INPUTS, withoutMarklessEnding(relative('pages', styled.page)));
		const { page, sheets } = appStyleRequests(base, styled, mac);
		return {
			pattern: styled.pattern,
			at: jobs.push(exportOf(page)) - 1,
			sheets: sheets.map((sheet) => ({
				node: sheet.node,
				snapPoint: sheet.snapPoint,
				at: jobs.push(exportOf(sheet)) - 1,
			})),
		};
	});
	const exported = await inPool(jobs, styleExportWorkers());
	const pages = planned.map(({ pattern, at, sheets }) => ({
		pattern,
		exported: exported[at]!,
		sheets: sheets.map(({ node, snapPoint, at: sheet }) => ({
			node,
			snapPoint,
			exported: exported[sheet]!,
		})),
	}));
	const style = nativeAppStyle(pages);
	writeFileSync(
		join(dir, STYLE_SIZE),
		`${JSON.stringify(nativeAppStyleSize(pages, style), null, '\t')}\n`,
	);
	return { style, fonts: appStyleFonts(pages) };
}

/**
 * An app folder, or a rung's App.tsui, built for a Mac window (the iOS host as a Mac Catalyst app): the iOS payload, styles whose
 * plans reach a Mac's window sizes and display ratios, and the shell's test labels when the rung's steps read them. The files the
 * shell carries, by path; the style inputs are written beside the app as for a phone build.
 */
export async function loadMacApp(
	dir: string,
	origin?: string,
): Promise<{ readonly assets: ProofAssets; readonly manifest: DeviceManifest }> {
	const name = basename(dir);
	const config = readAppConfig(dir);
	const appConfig = origin === undefined ? config : { ...config, origin };
	const titlebar: unknown = appConfig.mac?.titlebar;
	if (titlebar !== undefined && titlebar !== 'hiddenInset')
		throw new Error(`${name}: app.json's mac.titlebar is ${JSON.stringify(titlebar)}; the one it takes is "hiddenInset"`);
	const expectedPath = join(dir, 'expected.json');
	const expected = existsSync(expectedPath)
		? readProofExpected(JSON.parse(readFileSync(expectedPath, 'utf8')), expectedPath)
		: undefined;
	const labels: Array<[string, Uint8Array]> =
		expected && readsTestLabels(expected) ? [[PROOF_TEST_LABELS_PATH, new TextEncoder().encode('1')]] : [];
	const component = marklessFileIn(dir, COMPONENT_NAME);
	if (component !== undefined) {
		if (appConfig.mac?.titlebar !== undefined)
			throw new Error(`${name}: app.json's mac.titlebar is for an app of pages/; ${basename(component)} builds one screen`);
		const build = await compileRungComponent(dir, component, expected?.route, appConfig, 'ios');
		if (!build.payload)
			throw new Error(
				`${name}: ${basename(component)} has no ios build\n${build.diagnostics.map((d) => `  ${d.code}: ${d.message}`).join('\n')}`,
			);
		const assets: Array<[string, Uint8Array]> = [
			[PROOF_PAYLOAD_PATH, new TextEncoder().encode(JSON.stringify(build.payload))],
			...imageAssets(build.images),
			...labels,
		];
		if (build.styles.some((style) => style.cssText.length > 0) || build.stylesheets.length > 0) {
			writeStyleInput(join(dir, STYLE_INPUT), nativeStyleInput(build.payload, build.styles, build.stylesheets), name);
			const style = checkPageScroll(
				await styleExport(join(dir, STYLE_INPUT), name, 'mac'),
				build,
				relative(repoRoot, component),
				name,
			);
			const fonts = (JSON.parse(new TextDecoder().decode(style)) as StyleExportFonts).fonts ?? [];
			assets.push(...styleAssets([[PROOF_STYLE_PATH, styleFor(style, 'ios', name)]], fonts, name, dir));
		}
		return { assets: new Map(assets), manifest: build.manifest };
	}
	const build = await compileRungApp(dir, {
		target: 'ios',
		...(appConfig.device ? { device: appConfig.device } : {}),
		...(appConfig.origin !== undefined ? { origin: appConfig.origin } : {}),
		...(appConfig.navigationBar !== undefined ? { navigationBar: appConfig.navigationBar } : {}),
		...(appConfig.mac?.titlebar !== undefined ? { titlebar: appConfig.mac.titlebar } : {}),
	});
	if (!build.payload)
		throw new Error(
			`${name}: the app has no ios build\n${build.diagnostics.map((d) => `  ${d.page}: ${d.code}: ${d.message}`).join('\n')}`,
		);
	const assets: Array<[string, Uint8Array]> = [
		[PROOF_PAYLOAD_PATH, new TextEncoder().encode(JSON.stringify(build.payload))],
		...imageAssets(build.images),
		...labels,
	];
	if (build.styleInputs.length > 0) {
		const style = await appStyle(dir, name, build.styleInputs, true);
		const { files, scans } = nativeAppStyleFiles(style.style, 'ios', PROOF_STYLE_PATH, PROOF_STYLE_ROUTES_FOLDER);
		assets.push(...styleAssets([...files, ...(await dragonPlanScans(files, scans))], style.fonts, name, dir));
	}
	return { assets: new Map(assets), manifest: build.manifest };
}

/** A styled page whose scroll range Dragon cannot decide is a build error naming the file and the element. */
function checkPageScroll(
	bytes: Uint8Array,
	build: NativeBuild,
	filename: string,
	name: string,
): Uint8Array {
	const exported = JSON.parse(new TextDecoder().decode(bytes)) as Parameters<
		typeof pageScrollDiagnostics
	>[0];
	const unscrollable = pageScrollDiagnostics(exported, build, filename);
	if (unscrollable.length > 0)
		throw new Error(
			`${name}: ${basename(filename)} has no native build\n${unscrollable.map((d) => `  ${d.code}: ${d.message}`).join('\n')}`,
		);
	return bytes;
}

/** A style file with only one phone's target, so each phone parses its own layout and not the other's. */
function styleFor(bytes: Uint8Array, platform: ProofPlatform, name: string): Uint8Array {
	// The phone reads each interaction state's nodes whole.
	const style = readDragonStyleExport(bytes);
	const target = style.targets[platform];
	if (target === undefined) throw new Error(`${name}: the style export has no ${platform} target`);
	return new TextEncoder().encode(JSON.stringify({ ...style, targets: { [platform]: target } }));
}

/**
 * The style files and every font face they name, checked against the face's `sha256:` id: a face `from` the input is a file
 * of the rung, relative to `dir`; any other is in the Dragon checkout.
 */
function styleAssets(
	files: ReadonlyArray<[string, Uint8Array]>,
	fonts: ReadonlyArray<StyleFont>,
	name: string,
	dir: string,
): Array<[string, Uint8Array]> {
	const dragon = dragonDir();
	const assets: Array<[string, Uint8Array]> = [...files];
	for (const font of fonts) {
		const file = resolve(font.from === 'input' ? dir : dragon, font.file);
		if (!existsSync(file)) {
			throw new Error(
				font.from === 'input'
					? `${name}: font ${font.id} is not at ${file}`
					: `${name}: font ${font.id} is not at ${file} in the Dragon checkout ${dragon}`,
			);
		}
		const face = readFileSync(file);
		// The face Dragon bundles from its checkout (Ahem) is named, not hashed; the shells key it by that name.
		if (font.from !== 'input' && !font.id.startsWith('sha256:')) {
			assets.push([`${PROOF_FONTS_FOLDER}/${font.id}.ttf`, face]);
			continue;
		}
		const digest = `sha256:${createHash('sha256').update(face).digest('hex')}`;
		if (digest !== font.id)
			throw new Error(`${name}: ${file} is ${digest}, not the export's ${font.id}`);
		assets.push([`${PROOF_FONTS_FOLDER}/${digest.slice('sha256:'.length)}.ttf`, face]);
	}
	return assets;
}

/**
 * Reads a rung folder and compiles its App.tsui with the real compiler into the native payload both shells embed. A rung
 * with styles also writes Dragon's input and needs Dragon's export beside it.
 */
/** A rung's App.tsui built for one platform: as its page file when the rung names a route, so the router derives it. */
function compileRungComponent(
	dir: string,
	component: string,
	route: string | undefined,
	appConfig: AppConfig,
	target: ProofPlatform,
) {
	return compileNativeComponent({
		// Repo-relative: the scope class hashes the filename, so every checkout builds the same payload and style input.
		filename: relative(repoRoot, component),
		source: readFileSync(component, 'utf8'),
		...(route === undefined ? {} : { page: `pages/${route}${extname(component)}` }),
		readModule: readWorkspaceModule,
		readServedStylesheet: servedReader(dir),
		readServedFile: servedFileReader(dir),
		listServedFiles: servedFiles(dir),
		readAsset: assetReader,
		...(appConfig.device ? { device: appConfig.device } : {}),
		...(appConfig.origin !== undefined ? { origin: appConfig.origin } : {}),
		target,
	});
}

export async function loadRung(dir: string): Promise<ProofRung> {
	const name = basename(dir);
	const flowPath = join(dir, 'flow.yaml');
	const expectedPath = join(dir, 'expected.json');
	for (const required of [flowPath, expectedPath]) {
		if (!existsSync(required)) throw new Error(`${name}: ${basename(required)} is missing`);
	}
	const expected = readProofExpected(
		JSON.parse(readFileSync(expectedPath, 'utf8')),
		expectedPath,
	);
	const component = marklessFileIn(dir, COMPONENT_NAME);
	const assets: Record<ProofPlatform, Array<[string, Uint8Array]>> = { ios: [], android: [] };
	const matches: Record<ProofPlatform, Array<[string, Uint8Array]>> = { ios: [], android: [] };
	let manifest: DeviceManifest = { ios: [], android: [] };
	const appConfig = readAppConfig(dir);
	const served = `http://127.0.0.1:${APP_SERVER_PORT}`;
	if (expected.server === 'app' && appConfig.origin !== served)
		throw new Error(
			`${basename(dir)}: the runner serves this app's api/ routes at ${served}, and its app.json names ${appConfig.origin ?? 'no origin'}`,
		);
	if (component !== undefined) {
		const payloads: Partial<Record<ProofPlatform, string>> = {};
		for (const platform of PROOF_PLATFORMS) {
			const build = await compileRungComponent(dir, component, expected.route, appConfig, platform);
			if (!build.payload) {
				const lines = build.diagnostics.map(
					(diagnostic) => `  ${diagnostic.code}: ${diagnostic.message}`,
				);
				throw new Error(
					`${name}: ${basename(component)} has no ${platform} build\n${lines.join('\n')}`,
				);
			}
			manifest = build.manifest;
			payloads[platform] = JSON.stringify(build.payload);
			assets[platform].push([
				PROOF_PAYLOAD_PATH,
				new TextEncoder().encode(payloads[platform]),
			]);
			assets[platform].push(...imageAssets(build.images));
			if (
				build.styles.some((style) => style.cssText.length > 0) ||
				build.stylesheets.length > 0
			) {
				// Dragon lays out one input for both phones, so both must build the same views.
				if (
					payloads.ios !== undefined &&
					payloads.android !== undefined &&
					payloads.ios !== payloads.android
				)
					throw new Error(
						`${name}: a styled rung whose views differ per phone has no single style export yet`,
					);
				writeStyleInput(
					join(dir, STYLE_INPUT),
					nativeStyleInput(build.payload, build.styles, build.stylesheets),
					name,
				);
				if (platform === 'android') {
					const style = checkPageScroll(
						await styleExport(join(dir, STYLE_INPUT), name, true),
						build,
						relative(repoRoot, component),
						name,
					);
					const fonts =
						(JSON.parse(new TextDecoder().decode(style)) as StyleExportFonts).fonts ??
						[];
					for (const phone of PROOF_PLATFORMS)
						assets[phone].push(...styleAssets([[PROOF_STYLE_PATH, styleFor(style, phone, name)]], fonts, name, dir));
				}
			}
		}
	} else if (existsSync(join(dir, 'pages'))) {
		const payloads: Partial<Record<ProofPlatform, string>> = {};
		for (const platform of PROOF_PLATFORMS) {
			const build = await compileRungApp(dir, {
				target: platform,
				...(appConfig.device ? { device: appConfig.device } : {}),
				...(expected.refusedPages ? { partial: true } : {}),
				...(appConfig.origin !== undefined ? { origin: appConfig.origin } : {}),
				...(appConfig.navigationBar !== undefined
					? { navigationBar: appConfig.navigationBar }
					: {}),
			});
			if (!build.payload) {
				const lines = build.diagnostics.map(
					(diagnostic) =>
						`  ${diagnostic.page}: ${diagnostic.code}: ${diagnostic.message}`,
				);
				throw new Error(`${name}: the app has no ${platform} build\n${lines.join('\n')}`);
			}
			manifest = build.manifest;
			payloads[platform] = JSON.stringify(build.payload);
			assets[platform].push([
				PROOF_PAYLOAD_PATH,
				new TextEncoder().encode(payloads[platform]),
			]);
			assets[platform].push(...imageAssets(build.images));
			if (build.styleInputs.length > 0 && platform === 'android') {
				// Dragon lays out one input for both phones, so both must build the same views.
				if (payloads.ios !== payloads.android)
					throw new Error(
						`${name}: a styled app whose views differ per phone has no single style export yet`,
					);
				const style = await appStyle(dir, name, build.styleInputs);
				for (const phone of PROOF_PLATFORMS) {
					const shipped = nativeAppStyleFiles(style.style, phone, PROOF_STYLE_PATH, PROOF_STYLE_ROUTES_FOLDER);
					assets[phone].push(...styleAssets([...shipped.files, ...(await dragonPlanScans(shipped.files, shipped.scans))], style.fonts, name, dir));
					matches[phone].push(...shipped.matches);
				}
			}
		}
	} else if (existsSync(join(dir, HAND_MADE_PAYLOAD))) {
		for (const platform of PROOF_PLATFORMS)
			assets[platform].push([PROOF_PAYLOAD_PATH, readFileSync(join(dir, HAND_MADE_PAYLOAD))]);
	} else {
		throw new Error(`${name}: ${COMPONENT_NAME}${MARKLESS_SOURCE_ENDINGS.at(-1)} is missing`);
	}
	if (readsTestLabels(expected))
		for (const platform of PROOF_PLATFORMS)
			assets[platform].push([PROOF_TEST_LABELS_PATH, new TextEncoder().encode('1')]);
	return {
		name,
		dir,
		flowPath,
		flow: readFileSync(flowPath, 'utf8'),
		expected,
		app: appConfig,
		assets: { ios: new Map(assets.ios), android: new Map(assets.android) },
		matches: { ios: new Map(matches.ios), android: new Map(matches.android) },
		manifest,
	};
}
