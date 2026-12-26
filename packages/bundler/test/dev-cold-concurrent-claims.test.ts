import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';

vi.setConfig({ testTimeout: 300_000 });

const root = resolve(import.meta.dirname, '../../..');
const cleanupRoots: string[] = [];
const servers: ViteDevServer[] = [];
afterEach(async () => {
	await Promise.all(servers.splice(0).map((server) => server.close()));
	await Promise.all(cleanupRoots.splice(0).map((path) => rm(path, { force: true, recursive: true })));
});

// A page composing a drawer that composes rows that compose a ticket: each level adds handlers the page's resolver claims.
const files: Record<string, string> = {
	'ticket.tsui': `import { state } from '@markless/core';
export default function Ticket({ id, onPick }: { readonly id: string; readonly onPick: (id: string) => void }) @{
	let tab = state('overview');
	<article>
		<button type="button" onClick={() => (tab = 'overview')}>Overview {id}</button>
		<button type="button" onClick={() => onPick(id)}>Pick</button>
		@if (tab === 'activity') {
			<p>{tab}</p>
		}
	</article>
}
`,
	'drawer-body.tsui': `import Ticket from './ticket.tsui';
export default function DrawerBody({ ids, onPick }: { readonly ids: string[]; readonly onPick: (id: string) => void }) @{
	<div>
		@for (const id of ids; key id) {
			<Ticket id={id} onPick={onPick} />
		}
	</div>
}
`,
	'drawer.tsui': `import { state } from '@markless/core';
import DrawerBody from './drawer-body.tsui';
export default function Drawer({ ids, onClose }: { readonly ids: string[]; readonly onClose: () => void }) @{
	let open = state(true);
	let picked = state('');
	function pick(id: string) {
		picked = id;
	}
	<aside>
		<button type="button" onClick={() => { open = !open; onClose(); }}>Close {picked}</button>
		@if (open) {
			<DrawerBody ids={ids} onPick={pick} />
		}
	</aside>
}
`,
	'page.tsui': `import { state } from '@markless/core';
import Drawer from './drawer.tsui';
export function App() @{
	let ids = state(['1', '2']);
	let closed = state(0);
	<main>
		<button type="button" onClick={() => (ids = [...ids, String(ids.length + 1)])}>Add {closed}</button>
		<Drawer ids={ids} onClose={() => closed++} />
	</main>
}
`,
};

async function coldServer() {
	const fixtureRoot = await realpath(await mkdtemp(join(tmpdir(), 'markless-dev-cold-claims-')));
	cleanupRoots.push(fixtureRoot);
	const src = join(fixtureRoot, 'src');
	await mkdir(src, { recursive: true });
	await writeFile(join(fixtureRoot, 'index.html'), '<html><head></head><body></body></html>');
	for (const [name, source] of Object.entries(files)) await writeFile(join(src, name), source);
	const server = await createServer({
		configFile: false,
		root: fixtureRoot,
		logLevel: 'silent',
		environments: { ssr: { consumer: 'server' } },
		plugins: [
			{
				name: 'test:slow-children',
				enforce: 'pre',
				async load(id) {
					const ssr = this.environment.name === 'ssr';
					if ((ssr && id.endsWith('/drawer-body.tsui')) || (!ssr && id.endsWith('/ticket.tsui')))
						await new Promise((resolve) => setTimeout(resolve, 150 + Math.random() * 150));
					return null;
				},
			},
			markless({ executionLog: 'never' }),
		],
		resolve: { alias: marklessSourceAliases(root) },
		server: { hmr: true, middlewareMode: true, ws: false, watch: null },
	});
	servers.push(server);
	return server;
}

test('a cold dev server compiling one page for the server and the browser at once settles on one claim set', async () => {
	for (let round = 0; round < 40; round++) {
		const server = await coldServer();
		const results = await Promise.allSettled([
			server.environments.ssr.transformRequest('/src/page.tsui'),
			server.environments.client.transformRequest('/src/page.tsui'),
			server.environments.client.transformRequest('/src/page.tsui?markless-resume'),
		]);
		const refused = results.flatMap((result) => (result.status === 'rejected' ? [String(result.reason)] : []));
		expect(refused.filter((reason) => reason.includes('MARKLESS_RESOLVER_CLAIMS_DIVERGED'))).toEqual([]);
		await server.close();
		servers.splice(servers.indexOf(server), 1);
	}
});
