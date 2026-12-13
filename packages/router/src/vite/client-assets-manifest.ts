import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, normalize, relative } from 'pathe';
import { joinURL } from 'ufo';
import { marklessBuildManifestDir } from '@markless/bundler/rolldown';
import type { IdleFile, TrackedFilePreload } from '@markless/bundler/preload';
import type { FragmentSwapModules } from './entries/fragment-entry.ts';

export const MARKLESS_ROUTER_CLIENT_ASSETS_MANIFEST = 'router-client-manifest.json';

const MARKLESS_ROUTER_CLIENT_ASSETS_MANIFEST_VERSION = 1;
const VALID_ROUTE_FILE = /^pages\/.+\.(?:tsrx|mdx)$/;
const ABSOLUTE_OR_PROTOCOL_RELATIVE_URL = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

export interface MarklessRouterClientAssetRoutes {
	readonly navigation: Record<string, readonly string[]>;
	readonly ssr: Record<string, readonly string[]>;
	readonly styles: Record<string, readonly string[]>;
	// Code a landing preloads low priority after its markup: the templates its branch flips render.
	readonly idle?: Record<string, readonly string[]>;
	// Server only: files a landing's first-render code needs, preloaded after its code.
	readonly files?: Record<string, readonly TrackedFilePreload[]>;
	// Server only: files a page's controls read, fetched at idle when the connection allows ([href, bytes]).
	readonly idleFiles?: Record<string, readonly IdleFile[]>;
	// Server only: per route whose code reads a stored result it may fetch or compute, the bytes it loads before its first input.
	readonly firstLoadBytes?: Record<string, number>;
}

export interface MarklessRouterClientAssetsManifest {
	readonly version: 1;
	readonly base: string;
	readonly entries: {
		readonly resume: string;
		readonly prerenderWake?: string;
		readonly navigation: string;
		readonly fragment?: string;
		// The files the fragment entry statically imports: a preload of the entry alone leaves them a round late.
		readonly fragmentImports?: readonly string[];
		// The swap's lazy modules and their imports, shared-swap's then kept-swap's: a press fetches the ones the page shown needs.
		readonly fragmentSwapModules?: FragmentSwapModules;
	};
	readonly routes: MarklessRouterClientAssetRoutes;
	// Per route: the chunk holding its resume module, then the export evaluating it inside a pack and the export holding it.
	readonly resumeModules?: Readonly<Record<string, readonly string[]>>;
	// Maps the chunk specifiers chunks import each other by to their hashed URLs; every document carries it.
	readonly importMap?: { readonly imports: Readonly<Record<string, string>> };
}

export function createClientAssetsManifest(input: {
	readonly base: string;
	readonly resumeEntry: string;
	readonly prerenderWakeEntry?: string;
	readonly navigationEntry: string;
	readonly fragmentEntry?: string;
	readonly fragmentImports?: readonly string[];
	readonly fragmentSwapModules?: FragmentSwapModules;
	readonly routes: MarklessRouterClientAssetRoutes;
}): MarklessRouterClientAssetsManifest {
	return {
		version: MARKLESS_ROUTER_CLIENT_ASSETS_MANIFEST_VERSION,
		base: input.base,
		entries: {
			resume: input.resumeEntry,
			...(input.prerenderWakeEntry ? { prerenderWake: input.prerenderWakeEntry } : {}),
			navigation: input.navigationEntry,
			...(input.fragmentEntry ? { fragment: input.fragmentEntry } : {}),
			...(input.fragmentImports?.length ? { fragmentImports: input.fragmentImports } : {}),
			...(input.fragmentSwapModules?.some((files) => files.length)
				? { fragmentSwapModules: input.fragmentSwapModules }
				: {}),
		},
		routes: {
			navigation: sortRouteMap(input.routes.navigation),
			ssr: sortRouteMap(input.routes.ssr),
			styles: sortRouteMap(input.routes.styles),
			...(input.routes.idle && Object.keys(input.routes.idle).length
				? { idle: sortRouteMap(input.routes.idle) }
				: {}),
			...(input.routes.files && Object.keys(input.routes.files).length
				? { files: input.routes.files }
				: {}),
			...(input.routes.firstLoadBytes && Object.keys(input.routes.firstLoadBytes).length
				? { firstLoadBytes: input.routes.firstLoadBytes }
				: {}),
			...(input.routes.idleFiles && Object.keys(input.routes.idleFiles).length
				? { idleFiles: input.routes.idleFiles }
				: {}),
		},
	};
}

// The bundler renames chunks to the hash of their final bytes after the router captured its names.
export function renameClientAssetChunks<Manifest extends { readonly base: string }>(
	manifest: Manifest,
	renames: ReadonlyMap<string, string>,
): Manifest {
	const urls = new Map(
		[...renames].map(([previous, next]) => [
			joinURL(manifest.base, previous),
			joinURL(manifest.base, next),
		]),
	);
	return renameUrls(manifest, (url) => urls.get(url) ?? url);
}

function renameUrls<Value>(value: Value, rename: (url: string) => string): Value {
	if (typeof value === 'string') return rename(value) as Value;
	if (Array.isArray(value)) return value.map((item) => renameUrls(item, rename)) as Value;
	if (value && typeof value === 'object')
		return Object.fromEntries(
			Object.entries(value).map(([key, item]) => [
				key,
				key === 'base' ? item : renameUrls(item, rename),
			]),
		) as Value;
	return value;
}

export async function removeClientAssetsManifest(clientOutDir: string): Promise<void> {
	const path = clientAssetsManifestPath(clientOutDir);
	await Promise.all([
		rm(path, { force: true }),
		rm(clientAssetsManifestTemporaryPath(clientOutDir), { force: true }),
	]);
}

export async function writeClientAssetsManifest(
	clientOutDir: string,
	manifest: MarklessRouterClientAssetsManifest,
): Promise<void> {
	const validated = await validateClientAssetsManifest(manifest, manifest.base, clientOutDir);
	const path = clientAssetsManifestPath(clientOutDir);
	const temporaryPath = clientAssetsManifestTemporaryPath(clientOutDir);
	await mkdir(dirname(path), { recursive: true });
	await writeFile(temporaryPath, `${JSON.stringify(validated, null, 2)}\n`, 'utf8');
	await rename(temporaryPath, path);
}

export async function readClientAssetsManifest(
	clientOutDir: string,
	base: string,
): Promise<MarklessRouterClientAssetsManifest> {
	const path = clientAssetsManifestPath(clientOutDir);
	let source: string;
	try {
		source = await readFile(path, 'utf8');
	} catch (error) {
		throw clientAssetsManifestError(
			`is missing at ${path}. Build the client environment before the server environment`,
			error,
		);
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(source);
	} catch (error) {
		throw clientAssetsManifestError(`is malformed at ${path}`, error);
	}

	return validateClientAssetsManifest(parsed, base, clientOutDir);
}

export function clientAssetFileName(href: string, base: string): string {
	const dummyOrigin = 'https://markless-router.invalid/';
	if (
		hasControlCharacter(href) ||
		(!ABSOLUTE_OR_PROTOCOL_RELATIVE_URL.test(base) &&
			ABSOLUTE_OR_PROTOCOL_RELATIVE_URL.test(href))
	) {
		throw clientAssetsManifestError(
			`contains an asset URL outside base ${JSON.stringify(base)}: ${JSON.stringify(href)}`,
		);
	}
	let baseUrl: URL;
	let assetUrl: URL;
	try {
		baseUrl = new URL(base || '/', dummyOrigin);
		assetUrl = new URL(href, baseUrl);
	} catch (error) {
		throw clientAssetsManifestError(
			`contains an invalid asset URL ${JSON.stringify(href)}`,
			error,
		);
	}

	if (assetUrl.origin !== baseUrl.origin || assetUrl.search || assetUrl.hash) {
		throw clientAssetsManifestError(
			`contains an asset URL outside base ${JSON.stringify(base)}: ${JSON.stringify(href)}`,
		);
	}
	const basePath = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
	if (!assetUrl.pathname.startsWith(basePath)) {
		throw clientAssetsManifestError(
			`contains an asset URL outside base ${JSON.stringify(base)}: ${JSON.stringify(href)}`,
		);
	}

	let fileName: string;
	try {
		fileName = decodeURIComponent(assetUrl.pathname.slice(basePath.length));
	} catch (error) {
		throw clientAssetsManifestError(
			`contains an invalid encoded asset URL ${JSON.stringify(href)}`,
			error,
		);
	}
	const normalized = normalize(fileName);
	if (
		fileName === '' ||
		hasControlCharacter(fileName) ||
		fileName.includes('\\') ||
		isAbsolute(fileName) ||
		normalized !== fileName ||
		normalized === '..' ||
		normalized.startsWith('../')
	) {
		throw clientAssetsManifestError(`contains an unsafe asset path ${JSON.stringify(href)}`);
	}
	if (href !== joinURL(base, fileName)) {
		throw clientAssetsManifestError(
			`contains a non-canonical asset URL ${JSON.stringify(href)} for base ${JSON.stringify(base)}`,
		);
	}
	return fileName;
}

/** Where the client build leaves this manifest for the server build: outside the served client output. */
export function clientAssetsManifestPath(clientOutDir: string): string {
	return join(marklessBuildManifestDir(clientOutDir), MARKLESS_ROUTER_CLIENT_ASSETS_MANIFEST);
}

function clientAssetsManifestTemporaryPath(clientOutDir: string): string {
	return `${clientAssetsManifestPath(clientOutDir)}.tmp`;
}

async function validateClientAssetsManifest(
	input: unknown,
	base: string,
	clientOutDir: string,
): Promise<MarklessRouterClientAssetsManifest> {
	if (!isRecord(input)) {
		throw clientAssetsManifestError('must be a JSON object');
	}
	if (input.version !== MARKLESS_ROUTER_CLIENT_ASSETS_MANIFEST_VERSION) {
		throw clientAssetsManifestError(
			`has unsupported version ${JSON.stringify(input.version)}; expected ${MARKLESS_ROUTER_CLIENT_ASSETS_MANIFEST_VERSION}`,
		);
	}
	if (input.base !== base) {
		throw clientAssetsManifestError(
			`was built for base ${JSON.stringify(input.base)}; expected ${JSON.stringify(base)}`,
		);
	}
	if (!isRecord(input.entries)) {
		throw clientAssetsManifestError('has invalid entries');
	}
	if (!isRecord(input.routes)) {
		throw clientAssetsManifestError('has invalid route maps');
	}

	const entries = {
		resume: requiredString(input.entries.resume, 'entries.resume'),
		...(input.entries.prerenderWake !== undefined
			? {
					prerenderWake: requiredString(
						input.entries.prerenderWake,
						'entries.prerenderWake',
					),
				}
			: {}),
		navigation: requiredString(input.entries.navigation, 'entries.navigation'),
		...(input.entries.fragment !== undefined
			? { fragment: requiredString(input.entries.fragment, 'entries.fragment') }
			: {}),
		...(input.entries.fragmentImports !== undefined
			? {
					fragmentImports: requiredStrings(
						input.entries.fragmentImports,
						'entries.fragmentImports',
					),
				}
			: {}),
		...(input.entries.fragmentSwapModules !== undefined
			? {
					fragmentSwapModules: swapModules(input.entries.fragmentSwapModules),
				}
			: {}),
	};
	const routes = {
		navigation: routeMap(input.routes.navigation, 'routes.navigation'),
		ssr: routeMap(input.routes.ssr, 'routes.ssr'),
		styles: routeMap(input.routes.styles, 'routes.styles'),
		...(input.routes.idle !== undefined
			? { idle: routeMap(input.routes.idle, 'routes.idle') }
			: {}),
		...(input.routes.files !== undefined ? { files: routeFiles(input.routes.files) } : {}),
		...(input.routes.idleFiles !== undefined ? { idleFiles: routeIdleFiles(input.routes.idleFiles) } : {}),
		...(input.routes.firstLoadBytes !== undefined
			? { firstLoadBytes: routeFirstLoadBytes(input.routes.firstLoadBytes) }
			: {}),
	};
	assertMatchingRouteKeys(routes);
	const importMap = input.importMap === undefined ? undefined : importMapImports(input.importMap);
	const resumeModules =
		input.resumeModules === undefined ? undefined : routeResumeModules(input.resumeModules);

	const hrefs = new Set([
		entries.resume,
		...(entries.prerenderWake !== undefined ? [entries.prerenderWake] : []),
		entries.navigation,
		...(entries.fragment !== undefined ? [entries.fragment] : []),
		...(entries.fragmentImports ?? []),
		...(entries.fragmentSwapModules?.flat() ?? []),
		...Object.values(routes.navigation).flat(),
		...Object.values(routes.ssr).flat(),
		...Object.values(routes.styles).flat(),
		...Object.values(routes.idle ?? {}).flat(),
		...Object.values(routes.files ?? {}).flatMap((files) => files.map(({ href }) => href)),
		...Object.values(routes.idleFiles ?? {}).flatMap((files) => files.map(([href]) => href)),
		...Object.values(importMap?.imports ?? {}),
		...Object.values(resumeModules ?? {}).map(([href]) => href),
	]);
	for (const href of hrefs) {
		const fileName = clientAssetFileName(href, base);
		const assetPath = join(clientOutDir, fileName);
		const relativeAssetPath = relative(clientOutDir, assetPath);
		if (
			relativeAssetPath === '..' ||
			relativeAssetPath.startsWith('../') ||
			isAbsolute(relativeAssetPath)
		) {
			throw clientAssetsManifestError(
				`contains an unsafe asset path ${JSON.stringify(href)}`,
			);
		}
		try {
			if (!(await stat(assetPath)).isFile()) throw new Error('not a file');
		} catch (error) {
			throw clientAssetsManifestError(
				`references missing client asset ${JSON.stringify(href)}`,
				error,
			);
		}
	}

	return {
		version: MARKLESS_ROUTER_CLIENT_ASSETS_MANIFEST_VERSION,
		base,
		entries,
		routes,
		...(resumeModules ? { resumeModules } : {}),
		...(importMap ? { importMap } : {}),
	};
}

function routeResumeModules(input: unknown): Record<string, readonly string[]> {
	const modules = routeMap(input, 'resumeModules');
	for (const [routeFile, [href, ...exports]] of Object.entries(modules))
		if (!href || exports.length > 2 || !exports.every((name) => /^[\w$]+$/.test(name)))
			throw clientAssetsManifestError(
				`has an invalid resume module for route ${JSON.stringify(routeFile)}`,
			);
	return modules;
}

function swapModules(input: unknown): FragmentSwapModules {
	const label = 'entries.fragmentSwapModules';
	if (!Array.isArray(input) || input.length !== 2)
		throw clientAssetsManifestError(`has invalid ${label}`);
	return [requiredStrings(input[0], `${label}[0]`), requiredStrings(input[1], `${label}[1]`)];
}

function requiredStrings(input: unknown, label: string): readonly string[] {
	if (!Array.isArray(input)) throw clientAssetsManifestError(`has invalid ${label}`);
	return input.map((item, index) => requiredString(item, `${label}[${index}]`));
}

function routeMap(input: unknown, label: string): Record<string, readonly string[]> {
	if (!isRecord(input)) throw clientAssetsManifestError(`has invalid ${label}`);
	const routes: Record<string, readonly string[]> = {};
	for (const [routeFile, hrefs] of Object.entries(input)) {
		let decodedRouteFile: string;
		try {
			decodedRouteFile = decodeURIComponent(routeFile);
		} catch (error) {
			throw clientAssetsManifestError(
				`contains invalid route key ${JSON.stringify(routeFile)}`,
				error,
			);
		}
		if (
			!VALID_ROUTE_FILE.test(routeFile) ||
			hasControlCharacter(routeFile) ||
			decodedRouteFile !== routeFile ||
			routeFile.includes('\\') ||
			normalize(routeFile) !== routeFile
		) {
			throw clientAssetsManifestError(
				`contains invalid route key ${JSON.stringify(routeFile)}`,
			);
		}
		if (!Array.isArray(hrefs) || !hrefs.every((href) => typeof href === 'string')) {
			throw clientAssetsManifestError(
				`has invalid assets for route ${JSON.stringify(routeFile)}`,
			);
		}
		routes[routeFile] = hrefs;
	}
	return routes;
}

const FILE_PRELOAD_AS: ReadonlySet<unknown> = new Set(['fetch']);

function routeFiles(input: unknown): Record<string, readonly TrackedFilePreload[]> {
	const label = 'routes.files';
	if (!isRecord(input)) throw clientAssetsManifestError(`has invalid ${label}`);
	routeMap(
		Object.fromEntries(
			Object.entries(input).map(([route, files]) => [
				route,
				Array.isArray(files) ? files.map((file) => (isRecord(file) ? file.href : file)) : files,
			]),
		),
		label,
	);
	for (const [route, files] of Object.entries(input))
		for (const file of files as unknown[])
			if (
				!isRecord(file) ||
				!FILE_PRELOAD_AS.has(file.as) ||
				(file.type !== undefined && typeof file.type !== 'string')
			)
				throw clientAssetsManifestError(
					`has invalid files for route ${JSON.stringify(route)}`,
				);
	return input as Record<string, readonly TrackedFilePreload[]>;
}

function routeIdleFiles(input: unknown): Record<string, readonly IdleFile[]> {
	const label = 'routes.idleFiles';
	if (!isRecord(input)) throw clientAssetsManifestError(`has invalid ${label}`);
	for (const [route, files] of Object.entries(input))
		if (
			!Array.isArray(files) ||
			!files.every((file) => Array.isArray(file) && typeof file[0] === 'string' && typeof file[1] === 'number')
		)
			throw clientAssetsManifestError(`has invalid idle files for route ${JSON.stringify(route)}`);
	routeMap(
		Object.fromEntries(Object.entries(input).map(([route, files]) => [route, (files as IdleFile[]).map(([href]) => href)])),
		label,
	);
	return input as Record<string, readonly IdleFile[]>;
}

function routeFirstLoadBytes(input: unknown): Record<string, number> {
	if (
		!isRecord(input) ||
		!Object.entries(input).every(
			([route, bytes]) => VALID_ROUTE_FILE.test(route) && Number.isSafeInteger(bytes) && (bytes as number) >= 0,
		)
	)
		throw clientAssetsManifestError('has invalid routes.firstLoadBytes');
	return input as Record<string, number>;
}

function assertMatchingRouteKeys(routes: MarklessRouterClientAssetRoutes): void {
	const navigationKeys = Object.keys(routes.navigation).toSorted();
	for (const [label, routeMap] of [
		['SSR', routes.ssr],
		['style', routes.styles],
	] as const) {
		const keys = Object.keys(routeMap).toSorted();
		if (JSON.stringify(keys) !== JSON.stringify(navigationKeys)) {
			throw clientAssetsManifestError(
				`${label} route keys do not match navigation route keys`,
			);
		}
	}
}

function sortRouteMap(
	routes: Record<string, readonly string[]>,
): Record<string, readonly string[]> {
	return Object.fromEntries(
		Object.entries(routes)
			.toSorted(([left], [right]) => left.localeCompare(right))
			.map(([routeFile, hrefs]) => [routeFile, [...hrefs]]),
	);
}

function requiredString(input: unknown, label: string): string {
	if (typeof input !== 'string' || input === '') {
		throw clientAssetsManifestError(`has invalid ${label}`);
	}
	return input;
}

function hasControlCharacter(input: string): boolean {
	for (let index = 0; index < input.length; index++) {
		const code = input.charCodeAt(index);
		if (code <= 0x1f || code === 0x7f) return true;
	}
	return false;
}

function isRecord(input: unknown): input is Record<string, unknown> {
	return typeof input === 'object' && input !== null && !Array.isArray(input);
}

function clientAssetsManifestError(message: string, cause?: unknown): Error {
	return new Error(`Markless Router client-assets manifest ${message}.`, { cause });
}

function importMapImports(input: unknown): { readonly imports: Record<string, string> } {
	const imports = isRecord(input) ? input.imports : undefined;
	if (!isRecord(imports) || !Object.values(imports).every((href) => typeof href === 'string'))
		throw clientAssetsManifestError('has an invalid import map');
	return { imports: imports as Record<string, string> };
}
