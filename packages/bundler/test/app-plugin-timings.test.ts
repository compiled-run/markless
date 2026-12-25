import type { Plugin, ResolvedConfig } from 'vite';
import { afterEach, expect, test, vi } from 'vitest';
import {
	APP_PLUGIN_NOTICE_MS,
	APP_PLUGIN_NOTICE_SHARE,
	appPluginTimingsNotice,
	appPluginTimingsPlugin,
	type AppHookTiming,
} from '../src/vite/app-plugin-timings.ts';

const row = (overrides: Partial<AppHookTiming>): AppHookTiming => ({
	plugin: 'app:docs',
	hook: 'transform',
	calls: 10,
	ms: 1200,
	overlapped: false,
	...overrides,
});

afterEach(() => {
	vi.useRealTimers();
});

test('app plugins under the time line or the share of the build print nothing', () => {
	expect(appPluginTimingsNotice([row({ ms: APP_PLUGIN_NOTICE_MS - 1 })], 2000)).toBeUndefined();
	const build = 30_000;
	expect(appPluginTimingsNotice([row({ ms: build * APP_PLUGIN_NOTICE_SHARE - 1 })], build)).toBeUndefined();
});

test('slow app plugins are listed by time; overlapping ones are named without a number and not counted', () => {
	const notice = appPluginTimingsNotice(
		[
			row({ plugin: 'app:fast', hook: 'load', ms: 40 }),
			row({ plugin: 'app:docs', hook: 'buildStart', calls: 1, ms: 1500 }),
			row({ plugin: 'app:highlight', hook: 'transform', calls: 76, ms: 9000, overlapped: true }),
		],
		4000,
	)!;
	expect(notice).toContain('ran callbacks for 1.5s of this 4.0s build (39%)');
	expect(notice).toContain('  - plugin app:docs buildStart (1.5s, 1 call)');
	expect(notice).toContain('  - plugin app:highlight transform (76 calls)');
	expect(notice).not.toContain('app:fast');
	expect(notice).not.toContain('9.0s');
	expect(appPluginTimingsNotice([row({ ms: 9000, overlapped: true })], 10_000)).toBeUndefined();
});

async function buildStarts(appPlugin: Plugin, environments: readonly string[], waitMs: number) {
	vi.useFakeTimers({ toFake: ['performance', 'setTimeout'] });
	const timings = appPluginTimingsPlugin();
	const warn = vi.fn();
	await (timings.config as (config: object) => Promise<void>)({ plugins: [appPlugin] });
	(timings.configResolved as (config: ResolvedConfig) => void)({
		build: { rolldownOptions: { checks: { bundlerTimings: false } } },
		plugins: [appPlugin, timings],
		logger: { warn },
	} as unknown as ResolvedConfig);
	const contexts = environments.map((name) => ({ environment: { name, logger: { warn } } }));
	const started = contexts.map((context) => (appPlugin.buildStart as Function).call(context));
	await vi.advanceTimersByTimeAsync(waitMs);
	await Promise.all(started);
	for (const context of contexts) (timings.closeBundle as { handler: Function }).handler.call(context);
	return warn.mock.calls.map(([notice]) => notice as string);
}

test('one environment waiting on a buildStart for over a second is named', async () => {
	const notices = await buildStarts(
		{ name: 'app:scan', buildStart: () => new Promise((done) => setTimeout(done, 1200)) },
		['client'],
		1200,
	);
	expect(notices).toHaveLength(1);
	expect(notices[0]).toContain('  - plugin app:scan buildStart (1.2s, 1 call)');
});

test('environments building at once that wait on one shared buildStart are not each charged for it', async () => {
	let scan: Promise<void> | undefined;
	const notices = await buildStarts(
		{ name: 'app:scan', buildStart: () => (scan ??= new Promise((done) => setTimeout(done, 1200))) },
		['client', 'ssr'],
		1200,
	);
	expect(notices).toEqual([]);
});
