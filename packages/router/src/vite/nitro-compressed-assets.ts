import { extname, join } from 'pathe';
import type { Plugin } from 'vite';
import {
	listFiles,
	MARKLESS_BUILD_PREFIX,
	readTextFiles,
	writeFiles,
} from '@markless/bundler/rolldown';
import { writeCompressedCopies } from './compress-host.ts';

type EdgeRoute = {
	readonly src: string;
	readonly dest: string;
	readonly has: ReadonlyArray<{
		readonly type: 'header';
		readonly key: string;
		readonly value: string;
	}>;
	readonly headers: Readonly<Record<string, string>>;
};

type CompressedAssetsNitro = {
	options: {
		preset?: string;
		dev?: boolean;
		plugins: string[];
		virtual: Record<string, string>;
		baseURL?: string;
		serveStatic?: boolean | string;
		exportConditions?: readonly string[];
		output: { publicDir: string };
		compressPublicAssets?: boolean | { gzip?: boolean; brotli?: boolean | { quality: number }; zstd?: boolean };
		vercel?: { config?: { routes?: EdgeRoute[] } };
	};
	hooks: {
		hook(name: 'vite:compile:before' | 'compiled', handler: () => Promise<void>): unknown;
	};
};

// A rendered page is compressed per request while it streams, so brotli runs at a quality cheap enough to keep up.
export const RENDERED_BROTLI_QUALITY = 5;

// Each chunk is flushed as it is written, so a @pending arm reaches the browser before the data behind it is ready.
const COMPRESS_RENDERED_ID = '#markless-router/compress-rendered';
const compressRenderedSource = `import { constants, createBrotliCompress, createGzip } from 'node:zlib';
const accepts = (header, name) =>
	header.split(',').some((part) => {
		const [coding, ...params] = part.trim().toLowerCase().split(';');
		const q = params.map((param) => param.trim()).find((param) => param.startsWith('q='));
		return coding === name && (!q || Number(q.slice(2)) > 0);
	});
const compressed = (source, zip) =>
	new ReadableStream({
		start(controller) {
			zip.on('data', (chunk) => controller.enqueue(new Uint8Array(chunk)));
			zip.on('end', () => controller.close());
			zip.on('error', (error) => controller.error(error));
			void (async () => {
				const reader = source.getReader();
				try {
					for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read())
						if (!zip.write(chunk.value)) await new Promise((done) => zip.once('drain', done));
					zip.end();
				} catch (error) {
					zip.destroy(error);
				}
			})();
		},
		cancel(reason) {
			zip.destroy();
			return source.cancel(reason);
		},
	});
const compressRendered = (response, request) => {
	if (!(response instanceof Response) || !response.body || response.status === 206) return response;
	const headers = response.headers;
	if (headers.has('content-encoding') || !/^text\\/html\\b/i.test(headers.get('content-type') ?? '')) return response;
	if (/\\bno-transform\\b/i.test(headers.get('cache-control') ?? '')) return response;
	const accepted = request.headers.get('accept-encoding') ?? '';
	const encoding = accepts(accepted, 'br') ? 'br' : accepts(accepted, 'gzip') ? 'gzip' : undefined;
	const sent = new Headers(headers);
	sent.append('vary', 'accept-encoding');
	if (!encoding) return new Response(response.body, { status: response.status, statusText: response.statusText, headers: sent });
	sent.set('content-encoding', encoding);
	sent.delete('content-length');
	const zip =
		encoding === 'br'
			? createBrotliCompress({
					flush: constants.BROTLI_OPERATION_FLUSH,
					params: { [constants.BROTLI_PARAM_QUALITY]: ${RENDERED_BROTLI_QUALITY} },
				})
			: createGzip({ flush: constants.Z_SYNC_FLUSH });
	return new Response(compressed(response.body, zip), { status: response.status, statusText: response.statusText, headers: sent });
};
// Around the app, not in it: Nitro answers a page under a cache rule before any middleware of ours runs.
export default function compressRenderedPages(nitroApp) {
	const { fetch } = nitroApp;
	nitroApp.fetch = async (request) => compressRendered(await fetch(request), request);
}
`;

// Nitro's brotli runs at quality 11 unless told: about 30 to 37 ms a file against 0.4 to 0.5 ms at 9, for 4 to 15% fewer bytes.
export const PUBLIC_BROTLI_QUALITY = 9;

const EDGE_CONTENT_TYPES = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8' };

export interface CompressedAssetsState {
	// Client chunks a CDN host serves from their brotli copies.
	edgeBrotliDir?: string | undefined;
}

export function compressedAssetsState(): CompressedAssetsState {
	return {};
}

/** Whether a Nitro preset deploys to Cloudflare Workers or Pages. */
export function isCloudflarePreset(preset: string | undefined): boolean {
	return preset !== undefined && preset.startsWith('cloudflare') && preset !== 'cloudflare-dev';
}

// Only Node's own compression can flush a page while it streams, so no other host's server imports it.
const runsOnNode = (conditions: readonly string[] = []) =>
	!conditions.includes('bun') && !conditions.includes('deno');

// A server that serves its own files (node, bun, deno) gets gzip and brotli copies; a host with a CDN (vercel, netlify) compresses at its edge.
export function compressedAssetsModule(
	configured: boolean,
	state: CompressedAssetsState = compressedAssetsState(),
) {
	return {
		name: 'markless-router:compressed-assets',
		setup(nitro: CompressedAssetsNitro) {
			const { preset, serveStatic } = nitro.options;
			// The prerenderer is a second Nitro with its own preset and output; the files served are the build's own.
			if (preset === 'nitro-prerender') return;
			if (isCloudflarePreset(preset) && !nitro.options.dev) {
				// Cloudflare compresses static files at its edge and never serves Nitro's .gz or .br copies, which only count against its file limit.
				nitro.options.compressPublicAssets = false;
				return;
			}
			if (preset?.startsWith('vercel')) {
				if (configured) return;
				const base = nitro.options.baseURL ?? '/';
				nitro.options.vercel ??= {};
				nitro.options.vercel.config ??= {};
				nitro.options.vercel.config.routes = [
					...Object.entries(EDGE_CONTENT_TYPES).map(([extension, type]) => ({
						src: `^${escapeRegExp(`${base}${MARKLESS_BUILD_PREFIX}`)}(.+\\.${extension})$`,
						has: [
							{
								type: 'header' as const,
								key: 'accept-encoding',
								value: '.*\\bbr\\b.*',
							},
						],
						dest: `${base}${MARKLESS_BUILD_PREFIX}$1.br`,
						headers: {
							'content-encoding': 'br',
							'content-type': type,
							vary: 'Accept-Encoding',
						},
					})),
					...(nitro.options.vercel.config.routes ?? []),
				];
				state.edgeBrotliDir = join(nitro.options.output.publicDir, MARKLESS_BUILD_PREFIX);
				return;
			}
			if (!serveStatic || serveStatic === 'inline') return;
			if (!nitro.options.dev && runsOnNode(nitro.options.exportConditions)) {
				nitro.options.virtual[COMPRESS_RENDERED_ID] = compressRenderedSource;
				nitro.options.plugins.push(COMPRESS_RENDERED_ID);
			}
			if (configured) return;
			if (nitro.options.dev) {
				nitro.options.compressPublicAssets = {
					gzip: true,
					brotli: { quality: PUBLIC_BROTLI_QUALITY },
				};
				return;
			}
			// Nitro compresses every file at once, holding about 3 MB for each: a site with thousands runs out of memory.
			nitro.options.compressPublicAssets = false;
			const compress = () =>
				writeCompressedCopies(nitro.options.output.publicDir, PUBLIC_BROTLI_QUALITY);
			// All public files and prerendered pages are written, and the server's list of files is not made yet.
			nitro.hooks.hook('vite:compile:before', async () => {
				await compress();
				// Registered last, so it also finds what another module writes once the server is built.
				nitro.hooks.hook('compiled', compress);
			});
		},
	};
}

// Vercel's edge serves these copies; every other host gets its copies from Nitro.
export function brotliCopiesPlugin(state: CompressedAssetsState): Plugin {
	return {
		name: 'markless-router:brotli-copies',
		apply: 'build',
		applyToEnvironment: (environment) => environment.name === 'nitro',
		async buildStart() {
			if (state.edgeBrotliDir) await writeBrotliCopies(state.edgeBrotliDir);
		},
	};
}

async function writeBrotliCopies(folder: string): Promise<void> {
	const files = new Set(await listFiles(folder));
	const extensions = Object.keys(EDGE_CONTENT_TYPES).map((extension) => `.${extension}`);
	const uncopied = [...files].filter(
		(file) => extensions.includes(extname(file)) && !files.has(`${file}.br`),
	);
	const texts = await readTextFiles(uncopied.map((file) => join(folder, file)));
	const copies = await Promise.all(
		uncopied.map(
			async (file) =>
				[
					`${file}.br`,
					await brotli(texts.get(join(folder, file))!),
				] as const,
		),
	);
	await writeFiles(folder, new Map(copies));
}

// The web's brotli has no quality to set; Node and Bun run it at 11, the highest. Vercel's edge runs near 4, 15 to 20% larger.
async function brotli(text: string): Promise<Uint8Array> {
	const compressed = new Blob([text]).stream().pipeThrough(new CompressionStream('brotli'));
	return new Uint8Array(await new Response(compressed).arrayBuffer());
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
