import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { expect, test } from 'vitest';
import { callReachOf } from '../src/hooks/call-reach.ts';
import type { LinkResolveContext } from '../src/link-driver.ts';
import { createModuleSources } from '../src/module-sources.ts';
import { runtimeHost } from '../src/runtime-host.ts';

const dir = mkdtempSync(join(tmpdir(), 'markless-call-reach-'));
const setupFile = join(dir, 'setup.ts');
const packageFile = join(dir, 'node_modules', 'grids', 'index.js');
const sheetFile = join(dir, 'look.css');
mkdirSync(join(dir, 'node_modules', 'grids'), { recursive: true });
writeFileSync(sheetFile, 'p { color: red }');
writeFileSync(
	packageFile,
	`export class Field { constructor(n) { this.v = new Float32Array(n); } fill(k) { this.v.fill(k); return this; } }
export const stamp = () => performance.now();
`,
);
writeFileSync(
	setupFile,
	`import './look.css';
import { Field } from 'grids';
import { later } from 'nowhere';
export const field = (n: number) => new Field(n).fill(1).v;
export const after = () => later();
`,
);
const asked: string[] = [];
const context = {
	resolve: async (specifier: string) => {
		asked.push(specifier);
		return specifier === 'grids'
			? packageFile
			: specifier === './look.css'
				? { id: sheetFile }
				: null;
	},
} as unknown as LinkResolveContext;

test('a call is followed into a dependency package through the build resolver, and a file import runs no code', async () => {
	const result = await callReachOf(context, createModuleSources(runtimeHost), setupFile, 'field');
	expect(result.modules).toEqual([setupFile, sheetFile, packageFile]);
	expect(result.hostReads).toEqual([]);
	expect(result.unfollowable.map((entry) => `${entry.reason} ${entry.detail}`)).toEqual([
		'unresolved-import nowhere',
	]);
	expect([...new Set(asked)].sort()).toEqual(['./look.css', 'grids', 'nowhere']);
});
