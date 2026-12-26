import type { Plugin, PluginOption, ResolvedConfig, UserConfig } from 'vite';

// Markless's build work runs in its own plugins, so the bundler's plugin-timings notice would name callbacks an
// app author cannot change. Markless turns that notice off and reports only the plugins the app lists itself.

const frameworkPlugins = new WeakSet<object>();

/** Marks plugins a Markless package created, so an app's build never reports their time to the app author. */
export function markFrameworkPlugins<Option extends PluginOption | PluginOption[]>(
	plugins: Option,
): Option {
	const mark = (option: unknown): void => {
		if (!option) return;
		if (Array.isArray(option)) for (const item of option) mark(item);
		else if (typeof (option as PromiseLike<unknown>).then === 'function')
			void (option as PromiseLike<unknown>).then(mark, () => {});
		else if (typeof option === 'object') frameworkPlugins.add(option);
	};
	mark(plugins);
	return plugins;
}

const TIMED_HOOKS = [
	'buildStart',
	'resolveId',
	'resolveDynamicImport',
	'load',
	'transform',
	'moduleParsed',
	'buildEnd',
	'renderStart',
	'renderChunk',
	'augmentChunkHash',
	'generateBundle',
	'writeBundle',
	'banner',
	'footer',
	'intro',
	'outro',
	'resolveFileUrl',
] as const;

/** Wall time an app plugin's callbacks may take before the build names them. */
export const APP_PLUGIN_NOTICE_MS = 1000;
/** Share of an environment's build its app plugins' callbacks must also take. */
export const APP_PLUGIN_NOTICE_SHARE = 0.1;
// A hook whose calls overlapped more than this share of its time is named without a number: the sum counts time twice.
const OVERLAP_TOLERANCE = 0.01;
const LISTED_ROW_MS = 100;

export type AppHookTiming = {
	readonly plugin: string;
	readonly hook: string;
	readonly calls: number;
	readonly ms: number;
	/** Calls of this hook, in any environment, ran at the same time, so `ms` counts time twice. */
	readonly overlapped: boolean;
};

/** The notice for one environment's build, or undefined when the app's own plugins were not slow. */
export function appPluginTimingsNotice(
	rows: readonly AppHookTiming[],
	buildMs: number,
): string | undefined {
	const measured = rows.filter((row) => !row.overlapped).toSorted((a, b) => b.ms - a.ms);
	const totalMs = measured.reduce((sum, row) => sum + row.ms, 0);
	if (totalMs < APP_PLUGIN_NOTICE_MS || totalMs < buildMs * APP_PLUGIN_NOTICE_SHARE) return undefined;
	const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
	const calls = (count: number) => `${count} call${count === 1 ? '' : 's'}`;
	const overlapped = rows.filter((row) => row.overlapped).toSorted((a, b) => b.calls - a.calls);
	const lines = [
		`Plugins this app's config lists ran callbacks for ${seconds(totalMs)} of this ${seconds(buildMs)} build (${Math.round((totalMs / buildMs) * 100)}%). Markless's own plugins are not counted.`,
		...measured
			.filter((row) => row.ms >= LISTED_ROW_MS)
			.map((row) => `  - plugin ${row.plugin} ${row.hook} (${seconds(row.ms)}, ${calls(row.calls)})`),
	];
	if (overlapped.length)
		lines.push(
			'These callbacks overlapped, so their time is not added up; profile the build with `node --cpu-prof` to find their cost:',
			...overlapped.map((row) => `  - plugin ${row.plugin} ${row.hook} (${calls(row.calls)})`),
		);
	return lines.join('\n');
}

// Environments build at the same time, so a hook's overlap is measured across all of them.
type HookOverlap = { ms: number; overlapMs: number; inFlight: number; lastChange: number };

type Cost = { calls: number; ms: number; readonly overlap: HookOverlap };

type EnvironmentTimings = { readonly costs: Map<Plugin, Map<string, Cost>>; readonly start: number };

async function flattened(option: PluginOption | undefined): Promise<object[]> {
	const value = await option;
	if (!value) return [];
	if (Array.isArray(value)) return (await Promise.all(value.map(flattened))).flat();
	return [value];
}

/** Where Markless turned the bundler's plugin-timings notice off, reports the app's own plugins in its place. */
export function appPluginTimingsPlugin(): Plugin {
	const appPlugins = new Set<object>();
	const wrapped = new WeakSet<object>();
	const timings = new Map<string, EnvironmentTimings>();
	const overlaps = new Map<Plugin, Map<string, HookOverlap>>();
	let reporting = false;
	let config: ResolvedConfig | undefined;

	const environment = (name: string) => {
		let found = timings.get(name);
		if (!found) timings.set(name, (found = { costs: new Map(), start: performance.now() }));
		return found;
	};
	const overlapOf = (plugin: Plugin, hook: string) => {
		let byHook = overlaps.get(plugin);
		if (!byHook) overlaps.set(plugin, (byHook = new Map()));
		let overlap = byHook.get(hook);
		if (!overlap) byHook.set(hook, (overlap = { ms: 0, overlapMs: 0, inFlight: 0, lastChange: 0 }));
		return overlap;
	};
	const costOf = (timing: EnvironmentTimings, plugin: Plugin, hook: string) => {
		let byHook = timing.costs.get(plugin);
		if (!byHook) timing.costs.set(plugin, (byHook = new Map()));
		let cost = byHook.get(hook);
		if (!cost) byHook.set(hook, (cost = { calls: 0, ms: 0, overlap: overlapOf(plugin, hook) }));
		return cost;
	};
	const shift = (overlap: HookOverlap, now: number, change: 1 | -1) => {
		if (overlap.inFlight > 1) overlap.overlapMs += (overlap.inFlight - 1) * (now - overlap.lastChange);
		overlap.lastChange = now;
		overlap.inFlight += change;
	};
	const timed = (plugin: Plugin, hook: string, handler: (...args: unknown[]) => unknown) =>
		function (this: { environment?: { name: string } } | undefined, ...args: unknown[]) {
			const cost = costOf(environment(this?.environment?.name ?? 'build'), plugin, hook);
			const { overlap } = cost;
			const started = performance.now();
			cost.calls++;
			shift(overlap, started, 1);
			const settle = () => {
				const ended = performance.now();
				shift(overlap, ended, -1);
				cost.ms += ended - started;
				overlap.ms += ended - started;
			};
			let result: unknown;
			try {
				result = handler.apply(this, args);
			} catch (error) {
				settle();
				throw error;
			}
			if (typeof (result as PromiseLike<unknown> | undefined)?.then !== 'function') {
				settle();
				return result;
			}
			return (result as Promise<unknown>).then(
				(value) => {
					settle();
					return value;
				},
				(error: unknown) => {
					settle();
					throw error;
				},
			);
		};
	const wrap = (plugin: Plugin) => {
		if (wrapped.has(plugin)) return;
		wrapped.add(plugin);
		const hooks = plugin as unknown as Record<string, unknown>;
		for (const hook of TIMED_HOOKS) {
			const value = hooks[hook];
			if (typeof value === 'function') hooks[hook] = timed(plugin, hook, value as never);
			else if (value && typeof (value as { handler?: unknown }).handler === 'function')
				hooks[hook] = {
					...value,
					handler: timed(plugin, hook, (value as { handler: never }).handler),
				};
		}
	};

	return {
		name: 'markless:app-plugin-timings',
		apply: 'build',
		async config(userConfig: UserConfig) {
			for (const plugin of await flattened(userConfig.plugins))
				if (!frameworkPlugins.has(plugin)) appPlugins.add(plugin);
		},
		configResolved(resolved) {
			config = resolved;
			// An app that turned the bundler's own check on gets that notice, and no second one from Markless.
			const checks = (resolved.build as { rolldownOptions?: { checks?: { bundlerTimings?: boolean } } })
				.rolldownOptions?.checks;
			reporting = checks?.bundlerTimings === false;
			if (!reporting) return;
			for (const plugin of resolved.plugins) if (appPlugins.has(plugin)) wrap(plugin);
		},
		// An app plugin's buildStart may run before this one; its timing opens the environment's window then.
		buildStart() {
			if (reporting) environment(this.environment?.name ?? 'build');
		},
		closeBundle: {
			order: 'post',
			handler() {
				const name = this.environment?.name ?? 'build';
				const timing = timings.get(name);
				if (!reporting || !timing) return;
				timings.delete(name);
				const rows: AppHookTiming[] = [];
				for (const [plugin, byHook] of timing.costs)
					for (const [hook, cost] of byHook)
						rows.push({
							plugin: plugin.name,
							hook,
							calls: cost.calls,
							ms: cost.ms,
							overlapped: cost.overlap.overlapMs > cost.overlap.ms * OVERLAP_TOLERANCE,
						});
				const notice = appPluginTimingsNotice(rows, performance.now() - timing.start);
				if (notice) (this.environment?.logger ?? config?.logger)?.warn(notice);
			},
		},
	};
}
