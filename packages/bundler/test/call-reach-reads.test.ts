import { mkdtempSync, writeFileSync } from 'node:fs';
import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { expect, test, vi } from 'vitest';
import { planCall } from '../src/build-time-setup/call-plan.ts';
import type { LinkResolveContext } from '../src/link-driver.ts';
import { createModuleSources } from '../src/module-sources.ts';
import { runtimeHost } from '../src/runtime-host.ts';

vi.mock('node:fs', async (importOriginal) => {
	const actual = await importOriginal<typeof import('node:fs')>();
	return { ...actual, readFileSync: vi.fn(actual.readFileSync) };
});

// A build decides every candidate call; a module many of their reaches touch must be read from disk once, not once per call.
test('a module the reach of many calls writes is read once per build, and again only after it changes', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'markless-call-reach-reads-'));
	const shared = join(dir, 'shared.ts');
	writeFileSync(shared, `export let total = 0;\nexport function add(step: number) { total += step; return total; }\n`);
	const context = {
		resolve: async (specifier: string) => (specifier === './shared.ts' ? shared : null),
	} as unknown as LinkResolveContext;
	const importer = join(dir, 'page.ts');
	const readsOfShared = () =>
		vi.mocked(fs.readFileSync).mock.calls.filter(([path]) => path === shared).length;
	const sources = createModuleSources(runtimeHost);
	const plan = (step: number) =>
		planCall(context, sources, importer, { start: step, end: step + 1, specifier: './shared.ts', exportName: 'add', args: [step] }, (path) => path);

	const refusals = await Promise.all(Array.from({ length: 50 }, (_, step) => plan(step)));
	expect(refusals.every((refused) => Array.isArray(refused) && refused.length > 0)).toBe(true);
	expect(readsOfShared()).toBe(1);

	writeFileSync(shared, `export let total = 0;\nexport function add(step: number) { total += step * 2; return total; }\n`);
	sources.changed(shared);
	await plan(0);
	expect(readsOfShared()).toBe(2);
});
