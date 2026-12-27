import { rm } from 'node:fs/promises';
import { join } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { copyFailedLoadApp, FAILED_LOAD_PAGES, loggedFailure } from '../support/failed-load.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A value whose load throws on the server of a production build, with and without @catch.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 120_000 });

let root = '';
let server: BuiltServer | undefined;

beforeAll(async () => {
	root = await copyFailedLoadApp();
	await buildFixture({ root });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
});
afterAll(async () => {
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

test.each(FAILED_LOAD_PAGES)('/%s writes its failure to the log once, with the address and the stack', async (page) => {
	const response = await fetch(`${server!.origin}/${page}?from=mail`);
	expect(response.status).toBe(200);
	const html = await response.text();
	expect(html).not.toContain('__MARKLESS_DEV_ERROR__');
	if (page.startsWith('caught')) expect(html).toContain('<p id="failed">Try later</p>');
	const [address, stack] = await loggedFailure(server!.output, page);
	expect(address).toContain(`a load failed on /${page}?from=mail: Error: The orders are gone`);
	expect(stack).toMatch(/^\s+at .*:\d+:\d+/);
});
