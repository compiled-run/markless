import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildRouteManifestFromFileIds, matchRouteManifest } from '@markless/router';
import { afterAll, describe, expect, it } from 'vitest';
import { findCodeBlocks } from './code-blocks.ts';

const PAGE = new URL('../pages/_pages-files4-variants.mdx', import.meta.url);
const blocks = findCodeBlocks(readFileSync(PAGE, 'utf8'), PAGE.pathname);
const scratch = mkdtempSync(join(tmpdir(), 'pages-files4-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

type Routes = {
	addressOf: (file: string) => string;
	fileAt: (files: string[], address: string) => string | undefined;
	tidy: (typed: string) => string;
};

const FILES = [
	['index.tsui'],
	['index.tsui', 'volt.tsui'],
	['level-1.tsui', 'level-2.tsui'],
	['index.tsui', '2026.tsui'],
	['index.tsui', 'wrapped/2026.tsui'],
	['index.tsui', 'shop/index.tsui', 'shop/hats.tsui'],
	['index.tsui', 'Volt.tsui'],
];
const TYPED = ['/', '', 'volt', '/volt/', 'Volt', '/level-2', '2026', '/wrapped/2026', 'wrapped/2026/', '/shop', '/shop/hats', '/nope'];

const router = (files: string[], address: string) =>
	matchRouteManifest(address, buildRouteManifestFromFileIds(files.map((file) => `pages/${file}`)))?.route.file.slice('pages/'.length);

describe('the four playgrounds on /_pages-files4-variants answer addresses as the router does', () => {
	it('has four blocks, each with its routes.ts', () => {
		expect(blocks).toHaveLength(4);
		for (const block of blocks) expect(block.files.map((file) => file.name)).toContain('routes.ts');
	});

	blocks.forEach((block, at) => {
		it(`take ${at + 1}: every file's address and every typed address match the router's`, async () => {
			const path = join(scratch, `routes-${at}.ts`);
			writeFileSync(path, block.files.find((file) => file.name === 'routes.ts')?.code ?? '');
			const routes: Routes = await import(pathToFileURL(path).href);
			for (const files of FILES) {
				for (const file of files) {
					const [route] = buildRouteManifestFromFileIds([`pages/${file}`]).routes;
					expect(routes.addressOf(file)).toBe(route?.pathname);
				}
				for (const typed of TYPED)
					expect(routes.fileAt(files, routes.tidy(typed))).toBe(router(files, new URL(typed, 'https://site.example/').pathname));
			}
		});
	});
});
