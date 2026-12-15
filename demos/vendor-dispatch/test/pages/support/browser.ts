import type { Browser, Page } from '@playwright/test';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { launchBrowser } from '../../../../../scripts/test-utils/browser.ts';
import { type AppServer, startApp } from './app-server.ts';

export type PageSession = {
	readonly app: AppServer;
	readonly page: Page;
	open(path: string): Promise<void>;
	openWithoutScripts(path: string): Promise<Page>;
	apiRequests(path: string): string[];
};

export function usePageSession(): PageSession {
	let app: AppServer | undefined;
	let browser: Browser | undefined;
	let page: Page | undefined;
	let requested: string[] = [];

	beforeAll(async () => {
		[app, browser] = await Promise.all([startApp(), launchBrowser()]);
	});

	beforeEach(async () => {
		await page?.close();
		page = await required(browser).newPage();
		requested = [];
		page.on('request', (request) => requested.push(new URL(request.url()).pathname));
	});

	afterAll(async () => {
		await browser?.close();
		await app?.stop();
	});

	return {
		get app() {
			return required(app);
		},
		get page() {
			return required(page);
		},
		async open(path) {
			await required(page).goto(`${required(app).url}${path}`);
		},
		async openWithoutScripts(path) {
			const context = await required(browser).newContext({ javaScriptEnabled: false });
			const scriptless = await context.newPage();
			await scriptless.goto(`${required(app).url}${path}`);
			return scriptless;
		},
		apiRequests(path) {
			return requested.filter((pathname) => pathname === path);
		},
	};
}

function required<Value>(value: Value | undefined): Value {
	if (value === undefined) throw new Error('The page session has not started');
	return value;
}
