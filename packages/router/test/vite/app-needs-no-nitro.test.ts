import {
	cp,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	realpath,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, describe, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

// An app lists @markless/router and not nitro: its api/ routes, middleware and Nitro plugins still build and answer,
// and the server holds the one Nitro the router runs, also when the app lists a nitro of its own.

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 });

// Fails on main: the router writes an import of nitro into each api/ and middleware/ file.
const untilFixed = test.fails;

const packagesRoot = resolve(import.meta.dirname, '../../..');
const routerNitro = resolve(packagesRoot, 'router/node_modules/nitro');
const roots: string[] = [];

const viteConfig = `import { writeFileSync } from 'node:fs';
import { markless } from '@markless/bundler/vite';
import { router } from '@markless/router/vite';

export default {
	plugins: [markless(), router()],
	nitro: {
		rolldownConfig: {
			plugins: [
				{
					name: 'nitro-module-ids',
					generateBundle(_options, bundle) {
						const ids = Object.values(bundle).flatMap((chunk) => (chunk.type === 'chunk' ? chunk.moduleIds : []));
						writeFileSync(new URL('./nitro-module-ids.json', import.meta.url), JSON.stringify(ids));
					},
				},
			],
		},
	},
};
`;

async function app(ownNitro?: string): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-no-nitro-')));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures/no-nitro-app'), root, { recursive: true });
	const dependencies: Record<string, string> = {
		'@markless/core': '*',
		'@markless/router': '*',
		...(ownNitro && { nitro: '*' }),
	};
	await writeFile(
		join(root, 'package.json'),
		JSON.stringify({ name: 'no-nitro-app', private: true, type: 'module', dependencies }),
	);
	await writeFile(join(root, 'vite.config.ts'), viteConfig);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['bundler', 'core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	if (ownNitro) await symlink(ownNitro, join(root, 'node_modules/nitro'), 'dir');
	return root;
}

// A second install of the same nitro: its own folder, its dependencies shared, as a package manager lays out an app's own copy.
async function separateNitroCopy(): Promise<string> {
	const store = await realpath(await mkdtemp(join(tmpdir(), 'markless-own-nitro-')));
	roots.push(store);
	const installed = await realpath(routerNitro);
	const siblings = dirname(installed);
	await mkdir(join(store, 'node_modules'));
	for (const entry of await readdir(siblings)) {
		if (entry === 'nitro') continue;
		await symlink(join(siblings, entry), join(store, 'node_modules', entry), 'dir');
	}
	const copy = join(store, 'node_modules/nitro');
	await cp(installed, copy, { recursive: true, verbatimSymlinks: true });
	return copy;
}

async function packageRoot(file: string): Promise<string | undefined> {
	for (let dir = dirname(file); dir !== dirname(dir); dir = dirname(dir)) {
		const manifest = await readFile(join(dir, 'package.json'), 'utf8').catch(() => undefined);
		if (manifest !== undefined)
			return (JSON.parse(manifest) as { name?: string }).name === 'nitro' ? dir : undefined;
	}
	return undefined;
}

/** The nitro package folders the Nitro build bundled a module from. */
async function nitroCopies(root: string): Promise<string[]> {
	const ids = JSON.parse(await readFile(join(root, 'nitro-module-ids.json'), 'utf8')) as string[];
	const files = ids.filter((id) => id.startsWith('/')).map((id) => id.split('?')[0]!);
	const copies = await Promise.all(files.map(packageRoot));
	return [...new Set(copies.filter((dir): dir is string => dir !== undefined))];
}

const json = async (origin: string, path: string, init?: RequestInit) =>
	(await fetch(`${origin}${path}`, init)).json();

async function expectAppAnswers(origin: string): Promise<void> {
	const orders = await fetch(`${origin}/api/orders`);
	expect(await orders.json()).toEqual(['bolts']);
	expect(orders.headers.get('x-stamp')).toBe('middleware');
	expect(await json(origin, '/api/orders/7')).toEqual({ id: '7' });
	expect(await json(origin, '/api/clock')).toEqual({ reads: 1 });
	expect(await json(origin, '/api/clock')).toEqual({ reads: 1 });
	expect(await json(origin, '/api/booted')).toEqual({ booted: 'plugin' });
	const page = await fetch(origin);
	expect(page.headers.get('x-stamp')).toBe('middleware');
	expect(await page.text()).toContain('<li>bolts</li>');
}

describe('production build of an app that does not list nitro', () => {
	let root = '';
	let server: BuiltServer | undefined;
	let browser: Browser | undefined;
	let built: Promise<void> | undefined;
	const build = () =>
		(built ??= (async () => {
			root = await app();
			await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
			server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
				env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
			});
			browser = await launchBrowser(chromium);
		})());

	afterAll(async () => {
		await browser?.close();
		await server?.close();
	});

	untilFixed(
		'routes, a cached route, a route with params, middleware and a Nitro plugin answer',
		async () => {
			await build();
			await expectAppAnswers(server!.origin);
		},
	);

	untilFixed(
		'a form sent in place reaches its route and the page fetches the new list',
		async () => {
			await build();
			const context = await browser!.newContext();
			const page = await context.newPage();
			const documents: string[] = [];
			page.on('request', (request) => {
				if (request.isNavigationRequest()) documents.push(request.method());
			});
			try {
				await page.goto(server!.origin);
				await page.fill('[data-item]', 'nuts');
				await page.click('[data-submit]');
				await page.waitForFunction(() =>
					[...document.querySelectorAll('[data-orders] li')].some(
						(li) => li.textContent === 'nuts',
					),
				);
				expect(documents).toEqual(['GET']);
			} finally {
				await context.close();
			}
		},
	);

	untilFixed('the server holds one nitro: the one the router runs', async () => {
		await build();
		expect(await nitroCopies(root)).toEqual([await realpath(routerNitro)]);
	});
});

untilFixed(
	'production build of an app that lists its own nitro holds one nitro: the one the router runs',
	async () => {
		const root = await app(await separateNitroCopy());
		await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
		expect(await nitroCopies(root)).toEqual([await realpath(routerNitro)]);
		const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
			env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
		});
		try {
			await expectAppAnswers(server.origin);
		} finally {
			await server.close();
		}
	},
);

untilFixed(
	'dev server of an app that does not list nitro answers its routes, middleware and plugin',
	async () => {
		const root = await app();
		const server = await startFixtureDev(root);
		try {
			await expectAppAnswers(server.origin);
		} catch (error) {
			throw new Error(`${String(error)}\n${server.output()}`);
		} finally {
			await server.close();
		}
	},
);

afterAll(async () => {
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});
