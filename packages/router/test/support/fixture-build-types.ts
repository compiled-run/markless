import type { markless } from '@markless/bundler/vite';
import type { MarklessRouterOptions } from '../../src/vite/index.ts';

/** The JSON-serializable part of a fixture's `createBuilder` config. */
export type FixtureBuild = {
	readonly root: string;
	/** The fixture's own Vite config; without it the plugins are `markless()` and `router()`. */
	readonly configFile?: string;
	readonly markless?: Parameters<typeof markless>[0];
	/** Puts `@markless/ui`'s `ui()` before `markless()`, as an app that uses its icons does. */
	readonly ui?: true;
	readonly router?: MarklessRouterOptions;
	readonly nitro?: Record<string, unknown>;
	readonly build?: Record<string, unknown>;
	/** Vite's `resolve` options, such as `alias` or `tsconfigPaths`. */
	readonly resolve?: Record<string, unknown>;
	/** Vite's `base`: the URL prefix every page and asset of the app lives under. */
	readonly base?: string;
	/** Vite's log level for the build; silent unless a test reads what the build printed. */
	readonly logLevel?: 'warn' | 'info';
	/** Kills the build and rejects with a `stalled` error once it runs this long; such a build gets a process of its own. */
	readonly stallMs?: number;
};

/** What a failed build says: its own message, and each message of an aggregate. */
export type FixtureBuildReport = { readonly message: string; readonly errors?: readonly string[] };
