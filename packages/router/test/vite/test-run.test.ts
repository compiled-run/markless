import { fileURLToPath } from 'node:url';
import { createVitest } from 'vite-plus/test/node';
import { expect, test } from 'vitest';

const fixture = fileURLToPath(new URL('../../fixtures/test-one-config-app/', import.meta.url));

test("an app's tests run from its one vite.config.ts: api handlers, server modules, loaders and components, with no Nitro", async () => {
	const vitest = await createVitest(
		'test',
		{ root: fixture, watch: false, reporters: [], maxWorkers: 1 },
		{ logLevel: 'silent', server: { ws: false } },
	);
	try {
		const plugins = vitest.projects[0]!.vite.config.plugins.map((plugin) => plugin.name);
		expect(plugins.filter((name) => name.startsWith('nitro:'))).toEqual([]);
		expect(plugins).not.toContain('markless-router:request-files');
		expect(plugins).toContain('markless-router:anchors');

		await vitest.start();
		const files = vitest.state.getFiles();
		const failures = files.flatMap((file) =>
			file.result?.state === 'pass'
				? []
				: [
						`${file.name}: ${file.result?.errors?.map((error) => error.message).join('; ')}`,
					],
		);
		expect(failures).toEqual([]);
		expect(files.map((file) => file.name).sort()).toEqual([
			'test/order-link.test.ts',
			'test/orders.test.ts',
		]);
	} finally {
		await vitest.close();
	}
}, 120_000);
