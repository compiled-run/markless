import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const json = (path: string) => JSON.parse(read(path));

const root = json('../../../package.json');
const typescript7 = json('../../../scripts/typescript-7/package.json');
const router = json('../../router/package.json');
const formats = readdirSync(new URL('../templates/formats/', import.meta.url));

test('every starter format pins the vite-plus, vite alias, TypeScript 7 and content mapper the workspace checks with, and leaves nitro to the router', () => {
	expect(formats.toSorted()).toEqual(['bun', 'cloudflare', 'node']);
	for (const format of formats) {
		const manifest = json(`../templates/formats/${format}/package.json`);
		expect(manifest.dependencies['vite-plus'], format).toBe(root.devDependencies['vite-plus']);
		expect(manifest.devDependencies.vite, format).toBe(root.devDependencies.vite);
		expect(manifest.dependencies.nitro, format).toBeUndefined();
		expect(manifest.devDependencies.typescript, format).toBe(
			typescript7.devDependencies.typescript,
		);
		expect(manifest.devDependencies['@tsrx/content-mapper'], format).toBe(
			root.devDependencies['@tsrx/content-mapper'],
		);
	}
});

test('the cloudflare format pins the wrangler the router runs its Workers output under', () => {
	const manifest = json('../templates/formats/cloudflare/package.json');
	expect(manifest.devDependencies.wrangler).toBe(router.devDependencies.wrangler);
});
