import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// pages/index.tsrx throws while it renders; its message names a value no visitor may see.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 180_000 });

const SECRET = 'render-secret-3e91';
const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-production-error-')));
	await cp(resolve(import.meta.dirname, '../fixtures/production-error-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	vi.stubEnv('NODE_ENV', 'development');
	try {
		await buildFixture({ root });
	} finally {
		vi.unstubAllEnvs();
	}
});

afterAll(async () => {
	if (root) await rm(root, { recursive: true, force: true });
});

test.fails('a build made under NODE_ENV=development answers a render error with no message, stack or path', async () => {
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1', NODE_ENV: 'development' },
	});
	try {
		const response = await fetch(`${server.origin}/`);
		const body = await response.text();
		expect(response.status).toBe(500);
		expect(body).not.toContain(SECRET);
		expect(body).not.toContain(root);
		expect(body).not.toMatch(/\n\s+at /);
	} finally {
		await server.close();
	}
});
