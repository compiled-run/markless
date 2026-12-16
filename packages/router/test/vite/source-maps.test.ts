import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

// The server-boundary app built with source maps on: lib/quotes.ts and cases/inline-server-half.tsrx each keep an
// import.meta.env.SSR half the browser build drops.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 180_000 });

type SourceMap = { readonly sources: readonly string[]; readonly sourcesContent?: readonly (string | null)[] };

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
const maps = new Map<string, SourceMap>();
const mapText = new Map<string, string>();

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-source-maps-')));
	const fixture = resolve(import.meta.dirname, '../fixtures/server-boundary-app');
	await cp(fixture, root, { recursive: true, filter: (source) => !source.startsWith(join(fixture, 'cases')) });
	await cp(join(fixture, 'cases/inline-server-half.tsrx'), join(root, 'pages/inline-server-half.tsrx'));
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await writeFile(
		join(root, 'vendor/fake-pool/package.json'),
		JSON.stringify({ name: 'fake-pool', type: 'module', exports: './index.js' }),
	);
	await symlink(join(root, 'vendor/fake-pool'), join(root, 'node_modules/fake-pool'), 'dir');
	await buildFixture({ root, build: { sourcemap: true } });
	const publicDir = join(root, '.output/public');
	for (const entry of await readdir(publicDir, { recursive: true, withFileTypes: true })) {
		if (!entry.isFile() || !entry.name.endsWith('.map')) continue;
		const file = join(entry.parentPath, entry.name);
		const text = await readFile(file, 'utf8');
		mapText.set(file, text);
		maps.set(file, JSON.parse(text) as SourceMap);
	}
});

afterAll(async () => {
	if (root) await rm(root, { recursive: true, force: true });
});

function sourceText(pathEnd: string): string[] {
	const texts: string[] = [];
	for (const map of maps.values())
		map.sources.forEach((source, index) => {
			const text = map.sourcesContent?.[index];
			if (source.split('?')[0]!.endsWith(pathEnd) && text) texts.push(text);
		});
	return texts;
}

test.fails('a public source map carries the browser half of a shared loader but not its server half', () => {
	const quotes = sourceText('lib/quotes.ts');
	expect(quotes.length).toBeGreaterThan(0);
	for (const text of quotes) {
		expect(text).toContain('/api/quote?jobs=');
		expect(text).not.toContain('../server/vendors.ts');
		expect(text).not.toContain('quoteTotal(jobs)');
	}
});

test.fails("a page's import.meta.env.SSR half is not in any public source map", () => {
	const page = sourceText('pages/inline-server-half.tsrx');
	expect(page.length).toBeGreaterThan(0);
	for (const text of page) expect(text).toContain('browser:${jobs}');
	for (const text of mapText.values()) expect(text).not.toContain('inline-server-half-8d21');
});

test.fails('no public source map names the checkout path, raw or encoded', () => {
	expect(maps.size).toBeGreaterThan(0);
	for (const [file, text] of mapText) {
		expect(text.includes(root), file).toBe(false);
		expect(text.includes(encodeURIComponent(root)), file).toBe(false);
	}
});
