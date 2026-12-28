import { cp, mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, describe, expect, test } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

const roots: string[] = [];
const servers: BuiltServer[] = [];

interface BuiltApp {
	readonly origin: string;
	readonly root: string;
}

async function builtApp(
	files: Record<string, string>,
	{ base, api = true }: { readonly base?: string; readonly api?: boolean } = {},
): Promise<BuiltApp> {
	const root = await mkdtemp(join(tmpdir(), 'markless-asset-addresses-'));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures/api-page-app'), root, { recursive: true });
	// A page at any first segment would also answer the endpoints' addresses, which the build refuses.
	if (!api) await rm(join(root, 'api'), { recursive: true });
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
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	servers.push(server);
	return { origin: server.origin, root };
}

afterAll(async () => {
	for (const server of servers) await server.close();
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

async function expectMissingFilesUncached(origin: string): Promise<void> {
	for (const path of [
		'/build/chunk-GONE1234.js',
		'/build/page-scripts-GONE1234.js',
		'/build/assets/photo-GONE1234.png',
		'/_markless/links/gone.js',
	]) {
		const missing = await fetch(`${origin}${path}`);
		expect(missing.status, path).toBe(404);
		expect(missing.headers.get('cache-control'), path).toBe('no-store');
	}
}

async function expectBuildFilesServed({ origin, root }: BuiltApp): Promise<void> {
	const files = (await readdir(join(root, '.output/public/build'))).filter((file) =>
		file.endsWith('.js'),
	);
	expect(files.length).toBeGreaterThan(0);
	for (const file of files) {
		const served = await fetch(`${origin}/build/${file}`);
		expect(served.status, file).toBe(200);
		expect(served.headers.get('cache-control'), file).toContain('immutable');
	}
}

test("Vite's base goes before asset links only: pages, endpoints and files answer where a proxy that strips it asks", async () => {
	const app = await builtApp({}, { base: '/shop/' });
	const home = await fetch(`${app.origin}/`);
	expect(home.status).toBe(200);
	expect((await fetch(`${app.origin}/api/x`)).status).toBe(200);
	const links = [...(await home.text()).matchAll(/(?:src|href)="(\/shop\/[^"]+\.(?:js|css))"/g)];
	expect(links.length).toBeGreaterThan(0);
	for (const [, link] of links)
		expect((await fetch(`${app.origin}${link!.slice('/shop'.length)}`)).status, link).toBe(200);
	await expectBuildFilesServed(app);
	await expectMissingFilesUncached(app.origin);
}, 120_000);

const page = (title: string) => `export default function Page() @{ <h1>${title}</h1> }\n`;

describe("a page below /build answers beside the build's own files", () => {
	test.each<[string, Record<string, string>, readonly string[]]>([
		[
			'a folder, a markdown page and a page for the folder itself',
			{
				'pages/build/plans.tsui': page('Plans'),
				'pages/build/written-plans.mdx': '# Plans\n',
				'pages/build.mdx': '# Plans\n',
			},
			['/build/plans', '/build/written-plans', '/build'],
		],
		['a first segment read from the address', { 'pages/[section]/[name].tsui': page('Plans') }, ['/build/plans']],
		['a catch-all page', { 'pages/[...slug].tsui': page('Plans') }, ['/build/plans']],
	])(
		'%s',
		async (_name, files, addresses) => {
			const app = await builtApp(
				{ ...files, 'public/build/notes.txt': 'notes' },
				{ api: false },
			);
			for (const address of addresses) {
				const answer = await fetch(`${app.origin}${address}`);
				expect(answer.status, address).toBe(200);
				expect(await answer.text(), address).toMatch(/<h1[^>]*>.*Plans.*<\/h1>/);
			}
			expect(await (await fetch(`${app.origin}/build/notes.txt`)).text()).toBe('notes');
			await expectBuildFilesServed(app);
			await expectMissingFilesUncached(app.origin);
		},
		120_000,
	);
});
