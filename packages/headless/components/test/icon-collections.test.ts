import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { appPrefixes, fileUrl, readCollection } from '../src/icons/collection-loader.ts';
import { PACK_PREFIXES } from '../src/icons/pack-prefixes.ts';
import { icons } from '../src/icons/vite.ts';

let root: string;

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'markless-icons-'));
});

afterEach(() => {
	rmSync(root, { recursive: true, force: true });
});

function appWith(packages: Record<string, string>) {
	return {
		root,
		resolve: vi.fn(async (specifier: string, _importer: string) => {
			const prefix = packages[specifier];
			if (prefix === undefined) return undefined;
			const file = join(root, `${prefix}.json`);
			writeFileSync(file, JSON.stringify({ prefix, icons: {} }));
			return file;
		}),
	};
}

describe('installed collections', () => {
	test('a per-pack package wins over the whole-set bundle', async () => {
		const app = appWith({
			'@iconify-json/lucide/icons.json': 'per-pack',
			'@iconify/json/json/lucide.json': 'bundle',
		});

		expect((await readCollection('lucide', app)).prefix).toBe('per-pack');
		expect(app.resolve).toHaveBeenCalledWith(
			'@iconify-json/lucide/icons.json',
			`${root}/package.json`,
		);
	});

	test("the app's whole-set bundle serves a pack with no per-pack package", async () => {
		const app = appWith({ '@iconify/json/json/lucide.json': 'bundle' });

		expect((await readCollection('lucide', app)).prefix).toBe('bundle');
	});

	test('the whole-set bundle of this package serves an app that installed neither', async () => {
		expect((await readCollection('lucide', appWith({}))).prefix).toBe('lucide');
		expect((await readCollection('lucide')).prefix).toBe('lucide');
	});

	test('a resolver that throws counts as not installed', async () => {
		const app = { root, resolve: () => Promise.reject(new Error('cannot find it')) };

		expect((await readCollection('lucide', app)).prefix).toBe('lucide');
	});

	test('a collection installed by neither package names both options', async () => {
		await expect(readCollection('made-up-pack', appWith({}))).rejects.toThrow(
			/@iconify-json\/made-up-pack[\s\S]*@iconify\/json/,
		);
	});

	test("discovery finds per-pack packages the app's package.json or one above it names", async () => {
		const app = join(root, 'apps', 'shop');
		mkdirSync(app, { recursive: true });
		writeFileSync(
			join(root, 'package.json'),
			JSON.stringify({ devDependencies: { '@iconify-json/shared-pack': '1.0.0' } }),
		);
		writeFileSync(
			join(app, 'package.json'),
			JSON.stringify({
				dependencies: { '@iconify-json/made-up-pack': '1.0.0', vite: '8.0.0' },
			}),
		);

		expect((await appPrefixes(app)).sort()).toEqual(['made-up-pack', 'shared-pack']);
	});

	test('the list of packs names every file of the whole-set bundle', () => {
		const bundle = createRequire(import.meta.url).resolve('@iconify/json/package.json');
		const files = readdirSync(join(dirname(bundle), 'json'));

		expect(PACK_PREFIXES.map((prefix) => `${prefix}.json`).sort()).toEqual(files.sort());
	});

	test('the address of a pack file keeps every character of its path', () => {
		const path = '/my apps/50% #1?/é/\u{1F600}/a%20b/icons.json';

		expect(new URL(fileUrl(path)).href).toBe(pathToFileURL(path).href);
		expect(fileUrl('C:/apps/icons.json')).toBe('file:///C:/apps/icons.json');
	});

	test('a pack only the app has becomes an inline svg', async () => {
		writeFileSync(
			join(root, 'package.json'),
			JSON.stringify({ dependencies: { '@iconify-json/made-up-pack': '1.0.0' } }),
		);
		const file = join(root, 'icons.json');
		writeFileSync(
			file,
			JSON.stringify({
				prefix: 'made-up-pack',
				icons: { dot: { body: '<path d="M3 4"/>' } },
			}),
		);
		const transform = icons().transform as {
			handler(code: string, id: string): Promise<{ code: string } | undefined>;
		};
		const handler = transform.handler.bind({
			environment: { config: { root } },
			resolve: async (specifier: string) =>
				specifier === '@iconify-json/made-up-pack/icons.json' ? { id: file } : null,
			warn: vi.fn(),
			info: vi.fn(),
		});

		const result = await handler(
			"import { madeuppack } from '@markless/ui'; export function A() @{ <madeuppack.dot/> }",
			'/src/App.tsui',
		);

		expect(result?.code).toContain('<path d="M3 4"/>');
	});

	test('two prefixes that sanitize to one pack name are refused with both prefixes', () => {
		expect(() => icons({ availableCollections: ['test-pack', 'testpack'] })).toThrow(
			/pack name testpack is ambiguous between test-pack and testpack/,
		);
	});

	test('the default loader reads a real installed collection with no injected data', async () => {
		const plugin = icons();
		const transform = plugin.transform as {
			handler(code: string, id: string): Promise<{ code: string } | undefined>;
		};
		const handler = transform.handler.bind({ warn: vi.fn(), info: vi.fn() });

		const result = await handler(
			"import { lucide } from '@markless/ui'; export function A() @{ <lucide.check/> }",
			'/src/App.tsui',
		);

		expect(result?.code).toContain('<svg');
		expect(result?.code).toContain('viewBox="0 0 24 24"');
		expect(result?.code).toMatch(/<path\b/);
		expect(result?.code).not.toContain('lucide.check');
	});
});
