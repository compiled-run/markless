import { join, resolve } from 'pathe';
import { createServer } from 'vite';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { buildFixture, holdBuildSlot } from '../../router/test/support/fixture-build.ts';

// A whole Vite build: 2.6 s alone at load average 54, past 5 s in the pre-commit unit lane.
vi.setConfig({ testTimeout: 30_000 });

// index.html imports one constant from a CLI barrel whose other export spawns processes, the shape
// that once shipped markless.dev's whole CLI to the browser behind an empty stand-in; agent.html uses that export.
const fixture = resolve(import.meta.dirname, '../fixtures/vite-node-in-browser');

const modules = [
	'  → src/cli/index.ts',
	'  → src/cli/agent.ts',
	'  → src/cli/process-ancestry.ts',
	'      imports "node:child_process", a Node built-in module',
	'      imports "node:os", a Node built-in module',
];

describe('production builds', () => {
	// Taken before the tests' clocks start: files that hold a slot for their whole run can keep it for minutes.
	let release: (() => Promise<void>) | undefined;
	beforeAll(async () => {
		release = await holdBuildSlot();
	}, 600_000);
	afterAll(() => release?.());

	test('the page that uses only the constant builds', async () => {
		await expect(
			buildFixture({ root: fixture, configFile: join(fixture, 'vite.config.ts'), build: { write: false } }),
		).resolves.toBeUndefined();
	});

	test('a page that uses the barrel\'s Node export fails and names every module from the page to the Node import', async () => {
		await expect(
			buildFixture({
				root: fixture,
				configFile: join(fixture, 'vite.config.ts'),
				build: { write: false, rolldownOptions: { input: join(fixture, 'agent.html') } },
			}),
		).rejects.toThrow(
			[
				'  agent.html',
				'  → src/agent-main.ts',
				'  → src/agent.tsui',
				'  → src/agent.tsui (Markless render data module)',
				...modules,
				'      uses `process` at 9:10, a global only Node has: String(process.ppid)',
			].join('\n'),
		);
	});
});

test('the dev server refuses the module that imports Node', async () => {
	const server = await createServer({
		root: fixture,
		configFile: join(fixture, 'vite.config.ts'),
		logLevel: 'silent',
		server: { middlewareMode: true, ws: false, watch: null },
		optimizeDeps: { noDiscovery: true, include: [] },
	});
	try {
		const client = server.environments.client!;
		for (const url of ['/src/main.ts', '/src/root.tsui', '/src/cli/index.ts', '/src/cli/agent.ts'])
			await client.transformRequest(url);
		// Vite resolves a module's imports concurrently, so the first built-in to fail is reported.
		const error = await client.transformRequest('/src/cli/process-ancestry.ts').catch((e) => e);
		expect((error as Error).message).toContain(
			['  src/main.ts', '  → src/root.tsui', ...modules.slice(0, 3)].join('\n'),
		);
		expect((error as Error).message).toMatch(
			/\n {6}imports "node:(?:child_process|os)", a Node built-in module\n/,
		);
	} finally {
		await server.close();
	}
});
