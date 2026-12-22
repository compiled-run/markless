import type { Page } from '@playwright/test';

export type BrowserName = 'chromium' | 'webkit';
export type Mode = 'build' | 'dev';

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
