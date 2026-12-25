import type { Page } from '@playwright/test';
import { expect } from 'vitest';

export type BrowserName = 'chromium' | 'webkit';
export type Mode = 'build' | 'dev';

// A press on a dev page first fetches the code it runs, about 120 modules one after another: 1.2 s at most on a Mac's
// efficiency cores, 0.5 s on its fast ones. A built page has it preloaded.
export const pollIn =
	(mode: Mode) =>
	<T>(read: () => T | Promise<T>) =>
		expect.poll(read, { timeout: mode === 'dev' ? 5_000 : 1_000 });

/** The app `rows-rendered-in-browser.test.ts` serves built and in dev, opened by one browser from one of the two. */
export type RowsApp = {
	readonly browserName: BrowserName;
	readonly mode: Mode;
	/** Opens `path` in a context of its own, runs `run` once the page is idle, and fails on any page error. */
	visit(path: string, run: (page: Page) => Promise<void>): Promise<void>;
};

/** A set of lists that brings its own pages into that app. */
export type RowSet = {
	/** The app files it adds, by path from the app's root. */
	readonly files: Readonly<Record<string, string>>;
	/** Declares its tests; called for each browser with each server. */
	tests(app: RowsApp): void;
};
