import { join, resolve } from 'pathe';
import { expect, test, vi } from 'vitest';
import {
	buildFixtureOutput,
	waitForBuildSlotBeforeEachTest,
} from '../../router/test/support/fixture-build.ts';

vi.setConfig({ testTimeout: 60_000 });
waitForBuildSlotBeforeEachTest();

// The bundler prints its own notice only when plugins take enough of the build, which depends on the machine: the fixture prints the check it was given.
const fixture = resolve(import.meta.dirname, '../fixtures/vite-plugin-timings');
const build = (extra: Record<string, unknown> = {}) =>
	buildFixtureOutput({
		root: fixture,
		configFile: join(fixture, 'vite.config.ts'),
		logLevel: 'warn',
		build: { write: false, ...extra },
	});
const checksIn = (output: string) => [...output.matchAll(/^bundlerTimings: (.*)$/gm)].map(([, value]) => value);
const APP_NOTICE = "Plugins this app's config lists ran callbacks";

test("a Markless app's build names only the app's own slow plugin, never Markless's", async () => {
	const output = await build();
	expect(checksIn(output)).toEqual(['false']);
	expect(output).not.toContain('PLUGIN_TIMINGS');
	const notice = output.slice(output.indexOf(APP_NOTICE));
	expect(output).toContain(APP_NOTICE);
	expect(notice).toContain('plugin fixture:slow-callback buildStart');
	expect(notice).not.toMatch(/plugin (?:vite-plugin-)?markless/);
});

test('an app with no plugins of its own gets no plugin-timings notice', async () => {
	const output = await buildFixtureOutput({
		root: fixture,
		configFile: join(fixture, 'vite.quiet.config.ts'),
		logLevel: 'warn',
		build: { write: false },
	});
	expect(checksIn(output)).toEqual(['false']);
	expect(output).not.toContain('PLUGIN_TIMINGS');
	expect(output).not.toContain(APP_NOTICE);
});

test('an app that turns the bundler check on keeps it and gets no second notice', async () => {
	const output = await build({ rolldownOptions: { checks: { bundlerTimings: true } } });
	expect(checksIn(output)).toEqual(['true']);
	expect(output).not.toContain(APP_NOTICE);
});
