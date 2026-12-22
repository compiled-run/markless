import type { Browser, Page } from '@playwright/test';

/** The one production build that `app-found-defects.test.ts` serves every found defect's pages from. */
export type SharedApp = {
	/** The address the app is served at; known once the tests run. */
	origin(): string;
	browser(): Browser;
	/** Everything the build printed at warning level. */
	buildOutput(): string;
	/** Writes an app of its own from `files`, with this app's document and config, and returns its root for the caller to remove. */
	writeApp(files: Readonly<Record<string, string>>): Promise<string>;
	/** Opens `path` in a context of its own, runs `run` once the page is idle, and fails on any page error. */
	visit(path: string, run: (page: Page) => Promise<void>): Promise<void>;
};

/** A set of defects that brings its own pages into the shared app. */
export type FoundDefects = {
	/** The app files it adds, by path from the app's root. */
	readonly files?: Readonly<Record<string, string>>;
	/** A folder under `test/fixtures` it copies into the app's root. */
	readonly fixture?: string;
	/** Declares its tests. */
	tests(app: SharedApp): void;
};
