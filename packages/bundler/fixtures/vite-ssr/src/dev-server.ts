import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { renderToString, type SsrRenderable } from '@markless/core';
import {
	marklessBuildManifestPath,
	marklessImportMapPath,
} from '../../../src/build/build-manifests.ts';
import { MARKLESS_BUNDLE_GRAPH } from '../../../src/build/chunking.ts';
import { importMapScript } from '../../../src/build/content-hash-names.ts';
import { planModulePreloads, type ModulePreloadRoot } from '../../../src/build/preload-plan.ts';
import type { MarklessBundleGraph } from '../../../src/types.ts';
import {
	createFetchableDevEnvironment,
	createServerHotChannel,
	createServerModuleRunner,
	type EnvironmentOptions,
	type FetchableDevEnvironment,
	type Plugin,
} from 'vite';

type CreateEnvironment = NonNullable<NonNullable<EnvironmentOptions['dev']>['createEnvironment']>;
type SsrRunner = ReturnType<typeof createServerModuleRunner>;

type SsrEntry = {
	default: SsrRenderable & {
		readonly prerenderWakeModuleUrl?: string;
		readonly payloadView?: {
			readonly events?: ReadonlyArray<{
				readonly symbolIds?: ReadonlyArray<string>;
			}>;
			readonly domUpdates?: ReadonlyArray<{
				readonly symbolId?: string;
			}>;
		};
	};
	render?(options?: {
		readonly resumeModuleUrl?: string;
		readonly modulePreloads?: ReturnType<typeof planModulePreloads>;
	}): Promise<string>;
};

type FixtureSsrHostOptions = {
	readonly devRenderEntry?: string;
	readonly builtRenderEntry?: string;
};

type DevRequest = {
	url?: string;
	method?: string;
	headers: Record<string, string | string[] | undefined>;
};

type DevResponse = {
	statusCode: number;
	statusMessage: string;
	setHeader(name: string, value: string): void;
	end(body?: Uint8Array): void;
};

const REQUEST_LOG_PATH = '/__markless-fixture-requests';

// Fixture-only SSR host. Real apps should provide this from a runtime adapter
// or meta-framework; the markless bundler only needs SSR artifacts.
export function fixtureSsrHost(options: FixtureSsrHostOptions = {}): Plugin {
	return {
		name: 'fixture:markless-ssr-host',
		config() {
			return {
				environments: {
					ssr: {
						dev: {
							createEnvironment: ((name, config) => {
								let runner: SsrRunner | undefined;
								const environment = createFetchableDevEnvironment(name, config, {
									hot: true,
									transport: createServerHotChannel(),
									handleRequest(request) {
										runner ??= createServerModuleRunner(environment);
										return renderDevRequest(
											runner,
											request,
											options.devRenderEntry,
										);
									},
								});
								const close = environment.close.bind(environment);
								environment.close = async () => {
									await runner?.close();
									await close();
								};
								return environment;
							}) satisfies CreateEnvironment,
						},
					},
				},
			};
		},
		configureServer(server) {
			const scriptRequests = createScriptRequestLog();
			server.middlewares.use(async (incomingRequest, outgoingResponse, next) => {
				const request = incomingRequest as DevRequest;
				if (scriptRequests.handle(request, outgoingResponse as DevResponse)) {
					return;
				}
				if (!shouldRenderHtml(request)) {
					next();
					return;
				}

				try {
					const environment = server.environments.ssr as FetchableDevEnvironment;
					const response = await environment.dispatchFetch(toFetchRequest(request));
					await sendResponse(outgoingResponse as DevResponse, response);
				} catch (error) {
					server.ssrFixStacktrace(error as Error);
					next(error);
				}
			});
		},
		configurePreviewServer(server) {
			const scriptRequests = createScriptRequestLog();
			server.middlewares.use(async (incomingRequest, outgoingResponse, next) => {
				const request = incomingRequest as DevRequest;
				if (scriptRequests.handle(request, outgoingResponse as DevResponse)) {
					return;
				}
				if (!shouldRenderHtml(request)) {
					next();
					return;
				}

				try {
					const response = await renderPreviewRequest(
						server.config.root,
						server.config.build.outDir,
						options.builtRenderEntry,
					);
					await sendResponse(outgoingResponse as DevResponse, response);
				} catch (error) {
					next(error);
				}
			});
		},
	};
}

function createScriptRequestLog() {
	const scripts: string[] = [];

	return {
		handle(request: DevRequest, response: DevResponse): boolean {
			if (!request.url || request.method !== 'GET') return false;

			const pathname = new URL(request.url, requestOrigin(request)).pathname;
			if (pathname === REQUEST_LOG_PATH) {
				sendJsonResponse(response, { scripts });
				return true;
			}
			if (isScriptRequest(request, pathname)) {
				scripts.push(pathname);
			}
			return false;
		},
	};
}

async function renderDevRequest(runner: SsrRunner, request: Request, renderEntry?: string) {
	const url = new URL(request.url);
	if (!isHtmlRoute(url.pathname)) {
		return new Response('Not found', { status: 404 });
	}

	const entry = (await runner.import(renderEntry ?? '/src/root.tsui')) as SsrEntry;
	const html = renderEntry ? await entry.render!(undefined) : await renderToString(entry.default);
	return new Response(html, {
		headers: { 'Content-Type': 'text/html;charset=utf-8' },
	});
}

async function renderPreviewRequest(root: string, outDir: string, renderEntry?: string) {
	const dist = resolve(root, outDir);
	const resumeModuleUrl = await readClientResumeModuleUrl(dist);
	const entry = (await import(
		`${pathToFileURL(resolve(dist, renderEntry ?? 'server/root.js')).href}?preview=${Date.now()}`
	)) as SsrEntry;
	const modulePreloads = planModulePreloads({
		base: '/build/',
		bundleGraph: await readBundleGraph(dist),
		roots: [
			...preloadRootsFromArtifact(entry.default),
			{ name: bundleGraphRootFromUrl(resumeModuleUrl), priority: 'high' },
			// With the prerender wake channel on, the page resumes through this entry instead.
			...(entry.default.prerenderWakeModuleUrl
				? [
						{
							name: bundleGraphRootFromUrl(entry.default.prerenderWakeModuleUrl),
							priority: 'high' as const,
						},
					]
				: []),
		],
	});

	const renderOptions = { resumeModuleUrl, modulePreloads };
	const html = renderEntry
		? await entry.render!(renderOptions)
		: await renderToString(entry.default, renderOptions);
	// A packed build's chunks import each other by specifier; the host serves the map ahead of every module.
	const importMap = await readFile(marklessImportMapPath(dist), 'utf8').catch(
		() => undefined,
	);
	return new Response(importMap ? importMapScript(JSON.parse(importMap)) + html : html, {
		headers: { 'Content-Type': 'text/html;charset=utf-8' },
	});
}

function preloadRootsFromArtifact(artifact: SsrEntry['default']): ModulePreloadRoot[] {
	const view = artifact.payloadView;
	return [
		...(view?.events ?? []).flatMap((event) =>
			(event.symbolIds ?? []).map((name) => ({ name, priority: 'high' as const })),
		),
		...(view?.domUpdates ?? []).flatMap((update) =>
			update.symbolId ? [{ name: update.symbolId, priority: 'low' as const }] : [],
		),
	];
}

async function readClientResumeModuleUrl(dist: string) {
	const buildDir = resolve(dist, 'build');
	const candidates: string[] = [];
	const imported = new Set<string>();
	const imports = JSON.parse(
		(await readFile(marklessImportMapPath(dist), 'utf8').catch(() => '')) || '{}',
	) as { imports?: Record<string, string> };
	for (const fileName of await readdir(buildDir)) {
		if (!fileName.endsWith('.js')) continue;

		const source = await readFile(resolve(buildDir, fileName), 'utf8');
		if (source.includes('resumeContainerEvent')) candidates.push(fileName);
		for (const match of source.matchAll(/\bfrom\s*["']\.\/([^"']+\.js)["']/g))
			imported.add(match[1]!);
		for (const match of source.matchAll(/\bfrom\s*["']([^"'./][^"']*)["']/g)) {
			const url = imports.imports?.[match[1]!];
			if (url) imported.add(url.slice(url.lastIndexOf('/') + 1));
		}
	}
	// A packed build also exports the event handler from the chunk its entry facade initializes first.
	const fileName = candidates.find((name) => !imported.has(name)) ?? candidates[0];
	if (fileName) return `/build/${fileName}`;
	throw new Error('Expected built client resume module exporting resumeContainerEvent.');
}

async function readBundleGraph(dist: string): Promise<MarklessBundleGraph | undefined> {
	return JSON.parse(
		await readFile(marklessBuildManifestPath(dist, MARKLESS_BUNDLE_GRAPH), 'utf8'),
	) as MarklessBundleGraph;
}

function bundleGraphRootFromUrl(url: string): string {
	const pathname = new URL(url, 'http://fixture.local').pathname;
	if (pathname.startsWith('/build/')) {
		return pathname.slice('/build/'.length);
	}
	return pathname.replace(/^\//, '');
}

function isScriptRequest(request: DevRequest, pathname: string): boolean {
	const destination = request.headers['sec-fetch-dest'];
	return (
		destination === 'script' ||
		pathname.endsWith('.js') ||
		pathname.endsWith('.mjs') ||
		pathname.endsWith('.ts') ||
		pathname.endsWith('.tsui')
	);
}

function shouldRenderHtml(request: DevRequest) {
	if (!request.url || request.method !== 'GET') {
		return false;
	}

	const pathname = new URL(request.url, requestOrigin(request)).pathname;
	if (!isHtmlRoute(pathname)) {
		return false;
	}

	const accept = request.headers.accept;
	return typeof accept !== 'string' || accept.includes('text/html') || accept.includes('*/*');
}

function isHtmlRoute(pathname: string) {
	return pathname === '/' || pathname === '/index.html';
}

function toFetchRequest(request: DevRequest) {
	return new Request(new URL(request.url ?? '/', requestOrigin(request)), {
		headers: toFetchHeaders(request.headers),
		method: request.method,
	});
}

function toFetchHeaders(headers: DevRequest['headers']) {
	const next = new Headers();
	for (const [name, value] of Object.entries(headers)) {
		if (Array.isArray(value)) {
			for (const item of value) next.append(name, item);
		} else if (value) {
			next.set(name, value);
		}
	}
	return next;
}

function requestOrigin(request: DevRequest) {
	const host = typeof request.headers.host === 'string' ? request.headers.host : 'localhost';
	return `http://${host}`;
}

function sendJsonResponse(response: DevResponse, value: unknown) {
	response.statusCode = 200;
	response.statusMessage = 'OK';
	response.setHeader('Content-Type', 'application/json;charset=utf-8');
	response.end(new TextEncoder().encode(JSON.stringify(value)));
}

async function sendResponse(response: DevResponse, rendered: Response) {
	response.statusCode = rendered.status;
	response.statusMessage = rendered.statusText;
	for (const [name, value] of rendered.headers) {
		response.setHeader(name, value);
	}
	response.end(new Uint8Array(await rendered.arrayBuffer()));
}
