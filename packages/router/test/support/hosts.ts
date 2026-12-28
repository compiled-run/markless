import type { PresetName } from 'nitro/types';

/** How a host starts the files a build leaves for it. */
export type HostStart =
	| { readonly by: 'node' | 'bun' | 'deno'; readonly entry: string }
	| { readonly by: 'worker'; readonly config: string }
	| { readonly by: 'pages-worker'; readonly folder: string }
	/** The host calls a function in `entry` and serves the files in `files` itself. */
	| {
			readonly by: 'fetch' | 'node-handler' | 'node-server' | 'lambda' | 'stormkit' | 'azure';
			readonly entry: string;
			readonly files: string;
	  }
	/** The host serves files and runs no code, so only pages written at build time open. */
	| { readonly by: 'files'; readonly files: string };

const node = { by: 'node', entry: '.output/server/index.mjs' } as const;
const edgeOne = {
	by: 'fetch',
	entry: '.edgeone/cloud-functions/ssr-node/handler.js',
	files: '.edgeone/assets',
} as const;
const files = { by: 'files', files: '.output/public' } as const;

/** Every output Nitro can build: how the host starts it, or why no app is deployed with it. */
export const HOST_STARTS: { readonly [preset in PresetName]: HostStart | { readonly notAHost: string } } = {
	alwaysdata: node,
	'aws-amplify': {
		by: 'node-server',
		entry: '.amplify-hosting/compute/default/server.js',
		files: '.amplify-hosting/static',
	},
	'aws-lambda': { by: 'lambda', entry: '.output/server/index.mjs', files: '.output/public' },
	'azure-swa': { by: 'azure', entry: '.output/server/functions/index.mjs', files: '.output/public' },
	'base-worker': { notAHost: 'the base other Worker outputs extend' },
	bun: { by: 'bun', entry: '.output/server/index.mjs' },
	cleavr: node,
	'cloudflare-dev': { notAHost: 'the dev server for Cloudflare apps' },
	'cloudflare-durable': { by: 'worker', config: '.output/server/wrangler.json' },
	'cloudflare-module': { by: 'worker', config: '.output/server/wrangler.json' },
	'cloudflare-pages': { by: 'pages-worker', folder: 'dist' },
	'cloudflare-pages-static': { by: 'files', files: 'dist' },
	deno: { by: 'deno', entry: '.output/server/index.mjs' },
	'deno-server': { by: 'deno', entry: '.output/server/index.mjs' },
	'digital-ocean': node,
	edgeone: edgeOne,
	'edgeone-pages': edgeOne,
	'firebase-app-hosting': node,
	'flight-control': node,
	genezio: { by: 'lambda', entry: '.output/server/index.mjs', files: '.output/public' },
	'github-pages': files,
	'gitlab-pages': files,
	heroku: node,
	'iis-handler': node,
	'iis-node': node,
	koyeb: node,
	netlify: { by: 'fetch', entry: '.netlify/v1/functions/server/server.mjs', files: 'dist' },
	'netlify-edge': { by: 'fetch', entry: '.netlify/v1/edge-functions/server/server.mjs', files: 'dist' },
	'netlify-static': { by: 'files', files: 'dist' },
	'nitro-dev': { notAHost: 'the dev server' },
	'nitro-prerender': { notAHost: 'writes pages during a build' },
	'nitro-serve': { notAHost: 'runs an app without building it' },
	node,
	'node-cluster': node,
	'node-middleware': { notAHost: 'a handler for an existing Node server' },
	'node-server': node,
	'platform-sh': node,
	'render-com': node,
	standard: { by: 'fetch', entry: '.output/server/index.mjs', files: '.output/public' },
	static: files,
	stormkit: { by: 'stormkit', entry: '.stormkit/server/index.mjs', files: '.stormkit/public' },
	upsun: node,
	vercel: {
		by: 'fetch',
		entry: '.vercel/output/functions/__server.func/index.mjs',
		files: '.vercel/output/static',
	},
	'vercel-dev': { notAHost: 'the dev server for Vercel apps' },
	'vercel-static': { by: 'files', files: '.vercel/output/static' },
	zeabur: {
		by: 'node-handler',
		entry: '.zeabur/output/functions/__nitro.func/index.mjs',
		files: '.zeabur/output/static',
	},
	'zeabur-static': { by: 'files', files: '.zeabur/output/static' },
	zephyr: { by: 'fetch', entry: '.output/server/index.mjs', files: '.output/client' },
	zerops: node,
	'zerops-static': { by: 'files', files: '.zerops/output/static' },
};
