import { chromium, firefox, webkit } from '@playwright/test';
import { startBrowserBroker, type LaunchServer } from './browser-broker.ts';
import { showFirstPage } from './first-page.ts';

const types = { chromium, firefox, webkit };

const launch: LaunchServer = async (type, options) => {
	const server = await types[type].launchServer(options);
	if (type !== 'webkit') return server;
	// The first page of a new WebKit stalls for seconds in some CI jobs, even after `warm-webkit.mjs`; a test that got it ran out of its limit.
	try {
		const browser = await webkit.connect(server.wsEndpoint());
		await showFirstPage(browser);
		await browser.close();
		return server;
	} catch (error) {
		await server.kill();
		throw error;
	}
};

export default function setup(): Promise<() => Promise<void>> {
	return startBrowserBroker(launch, 5_000);
}
