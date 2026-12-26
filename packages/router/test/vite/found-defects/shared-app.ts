import type { Browser, Page } from '@playwright/test';

/** One production build that a test file serves several found defects' pages from. */
export type SharedApp = {
	/** The address the app is served at; known once the tests run. */
	origin(): string;
	browser(): Browser;
	/** Opens `path` in a context of its own, runs `run` once the page is idle, and fails on any page error. */
	visit(path: string, run: (page: Page) => Promise<void>): Promise<void>;
};

/** A shared app whose pages one development server serves too. */
export type SharedAppWithDev = SharedApp & {
	/** The address the development server serves the pages at; known once the tests run. */
	devOrigin(): string;
};

/** A set of defects that brings its own pages into the shared app. */
export type FoundDefects<App extends SharedApp = SharedApp> = {
	/** The app files it adds, by path from the app's root. */
	readonly files?: Readonly<Record<string, string>>;
	/** A folder under `test/fixtures` it copies into the app's root. */
	readonly fixture?: string;
	/** Declares its tests. */
	tests(app: App): void;
};
