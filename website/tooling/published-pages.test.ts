import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { publishedPages, withoutTrialPages } from './published-pages.ts';

test("the router's page globs leave out trial pages and trial folders, and every other glob stays", () => {
	expect(withoutTrialPages("const a = import.meta.glob('/pages/**/*.mdx', { query: '?x' });")).toBe(
		"const a = import.meta.glob(['/pages/**/*.mdx', '!/pages/**/_*', '!/pages/**/_*/**'], { query: '?x' });",
	);
	expect(withoutTrialPages("import.meta.glob(['/pages/**/*.tsui', '/pages/**/*.mdx'])")).toBe(
		"import.meta.glob(['/pages/**/*.tsui', '/pages/**/*.mdx', '!/pages/**/_*', '!/pages/**/_*/**'])",
	);
	expect(withoutTrialPages("import.meta.glob(['/document.tsui'])")).toBeUndefined();
});

test('only a build leaves them out, it says how many, and a trial page that still gets in stops it', () => {
	const dir = mkdtempSync(join(tmpdir(), 'trial-pages-'));
	try {
		for (const file of ['index.mdx', '_one.mdx', '_two.tsui']) writeFileSync(join(dir, file), '');
		const plugin = publishedPages(dir);
		expect(plugin.apply).toBe('build');
		const generate = (ids: string[]) => {
			const said: string[] = [];
			(plugin.generateBundle as (this: unknown) => void).call({
				getModuleIds: () => ids,
				environment: { config: { consumer: 'client' }, logger: { info: (line: string) => said.push(line) } },
				error: (message: string) => {
					throw new Error(message);
				},
			});
			return said;
		};
		expect(generate([join(dir, 'index.mdx')])).toEqual([expect.stringContaining('Left 2 trial pages')]);
		expect(() => generate([`${join(dir, '_one.mdx')}?markless-route`])).toThrow('_one.mdx');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
