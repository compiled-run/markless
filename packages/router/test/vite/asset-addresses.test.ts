import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

const roots: string[] = [];
const servers: BuiltServer[] = [];
let server: BuiltServer | undefined;

async function builtApp(files: Record<string, string>, base?: string): Promise<BuiltServer> {
	const root = await mkdtemp(join(tmpdir(), 'markless-asset-addresses-'));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures/api-page-app'), root, { recursive: true });
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(
			resolve(import.meta.dirname, '../../..', pkg),
			join(root, 'node_modules/@markless', pkg),
			'dir',
		);
	await buildFixture({ root, ...(base && { base }) });
	const started = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	servers.push(started);
	return started;
}

// An app built for a proxy that serves it under /shop and strips that prefix.
beforeAll(async () => {
	server = await builtApp({}, '/shop/');
}, 120_000);

afterAll(async () => {
	for (const started of servers) await started.close();
	for (const root of roots) await rm(root, { recursive: true, force: true });
});

test("Vite's base goes before asset links only: pages, endpoints and files answer where the proxy asks", async () => {
	const page = await fetch(`${server!.origin}/`);
	expect(page.status).toBe(200);
	expect((await fetch(`${server!.origin}/api/x`)).status).toBe(200);
	const links = [...(await page.text()).matchAll(/(?:src|href)="(\/shop\/[^"]+\.(?:js|css))"/g)];
	expect(links.length).toBeGreaterThan(0);
	for (const [, link] of links)
		expect((await fetch(`${server!.origin}${link!.slice('/shop'.length)}`)).status, link).toBe(
			200,
		);
});

test('a hashed file this build does not have answers 404 that no cache keeps', async () => {
	for (const path of ['/build/chunk-GONE1234.js', '/_markless/links/gone.js']) {
		const missing = await fetch(`${server!.origin}${path}`);
		expect(missing.status, path).toBe(404);
		expect(missing.headers.get('cache-control'), path).toBe('no-store');
	}
});

test("a page in pages/build answers, although the build's own files are at /build", async () => {
	const { origin } = await builtApp({
		'pages/build/plans.tsrx': 'export default function Plans() @{ <h1>Plans</h1> }\n',
	});
	const page = await fetch(`${origin}/build/plans`);
	expect(page.status).toBe(200);
	expect(await page.text()).toContain('Plans');
}, 120_000);
