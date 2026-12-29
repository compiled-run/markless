import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { createServer } from 'vite';
import { expect, onTestFinished, test } from 'vitest';
import { router } from '../../src/vite/index.ts';

// Dev source-module requests (T104 living-proof regression): Vite's glob
// imports emit ROOT-RELATIVE page-module URLs (/pages/r/[repo]/index.tsui
// ?import&markless-resume). The dev server does not recognize the .tsui
// extension as a module request at that shape, so the request falls through
// to the nitro route handler and 404s — killing the first full-resume wake
// of every dev interaction. The router's dev middleware must rewrite such
// requests to the /@fs/<absolute> form, which Vite serves.

type MiddlewareHandler = (
	req: { url?: string },
	res: unknown,
	next: (error?: unknown) => void,
) => Promise<void>;

async function devSourceModuleHandler(root: string): Promise<MiddlewareHandler> {
	const { environments, close } = await createServer({
		root,
		configFile: false,
		logLevel: 'silent',
		server: { middlewareMode: true, watch: null, ws: false },
	});
	onTestFinished(close);
	const plugins = router().flat() as Array<{
		readonly name?: string;
		readonly configResolved?: (config: unknown) => void;
		readonly configureServer?: (server: unknown) => void;
	}>;
	const plugin = plugins.find(
		(candidate) => candidate.name === 'markless-router:dev-source-module-requests',
	);
	expect(plugin, 'dev source-module request plugin registered by router()').toBeDefined();
	plugin!.configResolved?.({ root, command: 'serve' });
	let handler: MiddlewareHandler | undefined;
	plugin!.configureServer?.({
		environments,
		middlewares: {
			use(use: MiddlewareHandler) {
				handler = use;
			},
		},
	});
	expect(handler, 'middleware installed on configureServer').toBeDefined();
	return handler!;
}

function appRootWithPage(): string {
	const root = mkdtempSync(join(tmpdir(), 'markless-router-dev-source-'));
	mkdirSync(join(root, 'pages/r/[repo]'), { recursive: true });
	writeFileSync(
		join(root, 'pages/r/[repo]/index.tsui'),
		'export default function Page() @{ <p /> }',
	);
	return root;
}

test('rewrites root-relative .tsui module requests to the servable /@fs form', async () => {
	const root = appRootWithPage();
	const handler = await devSourceModuleHandler(root);

	const req = { url: '/pages/r/[repo]/index.tsui?import&markless-resume' };
	let nexted = false;
	await handler(req, undefined, () => {
		nexted = true;
	});

	expect(nexted).toBe(true);
	expect(req.url).toBe(`/@fs${root}/pages/r/[repo]/index.tsui?import&markless-resume`);
});

test('leaves page routes and missing files untouched', async () => {
	const root = appRootWithPage();
	const handler = await devSourceModuleHandler(root);

	// A real app route: no extension, no module query — nitro must keep it.
	const route = { url: '/r/alpha-project-a' };
	await handler(route, undefined, () => {});
	expect(route.url).toBe('/r/alpha-project-a');

	// A .tsui URL without a module-request query stays a route candidate.
	const bare = { url: '/pages/r/[repo]/index.tsui' };
	await handler(bare, undefined, () => {});
	expect(bare.url).toBe('/pages/r/[repo]/index.tsui');

	// A module query for a file that does not exist under root: untouched, so
	// the 404 stays honest instead of becoming a confusing @fs denial.
	const missing = { url: '/pages/nope.tsui?import&markless-resume' };
	await handler(missing, undefined, () => {});
	expect(missing.url).toBe('/pages/nope.tsui?import&markless-resume');
});
