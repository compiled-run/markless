import { join, resolve } from 'pathe';
import { expect, test, vi } from 'vitest';
import { buildFixtureOutput } from '../../router/test/support/fixture-build.ts';

vi.setConfig({ testTimeout: 60_000 });

// The fixture's own plugin holds the thread 1.5 s, so the bundler's check always has something to report.
const fixture = resolve(import.meta.dirname, '../fixtures/vite-plugin-timings');
const build = (extra: Record<string, unknown> = {}) =>
	buildFixtureOutput({
		root: fixture,
		configFile: join(fixture, 'vite.config.ts'),
		logLevel: 'warn',
		build: { write: false, ...extra },
	});

test("a Markless app's build prints no bundler plugin-timings notice", async () => {
	expect(await build()).not.toContain('PLUGIN_TIMINGS');
});

test('an app that turns the bundler check on gets its notice', async () => {
	expect(await build({ rolldownOptions: { checks: { bundlerTimings: true } } })).toContain(
		'PLUGIN_TIMINGS',
	);
});
