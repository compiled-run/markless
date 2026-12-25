import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { afterEach, expect, test } from 'vitest';
import {
	NITRO_CONTEXT_MODULE,
	requestContextModule,
} from '../../src/vite/nitro-request-context.ts';

let buildDir = '';
afterEach(async () => {
	if (buildDir) await rm(buildDir, { recursive: true, force: true });
});

const nitroWith = async (experimental?: { asyncContext?: boolean }) => {
	buildDir = await mkdtemp(join(tmpdir(), 'markless-request-context-module-'));
	return { options: { buildDir, experimental, plugins: [] as string[] } };
};

test('an app without Nitro request context gets no plugin', async () => {
	for (const experimental of [undefined, {}, { asyncContext: false }]) {
		const nitro = await nitroWith(experimental);
		await requestContextModule().setup(nitro);
		expect(nitro.options.plugins).toEqual([]);
	}
});

test('an app with Nitro request context gets one plugin', async () => {
	const nitro = await nitroWith({ asyncContext: true });
	await requestContextModule().setup(nitro);
	expect(nitro.options.plugins).toHaveLength(1);
});

test("the plugin's import names the module that holds Nitro's request context", async () => {
	const { nitroAsyncContext } = (await import(NITRO_CONTEXT_MODULE)) as {
		nitroAsyncContext?: { tryUse?: unknown };
	};
	expect(typeof nitroAsyncContext?.tryUse).toBe('function');
});
