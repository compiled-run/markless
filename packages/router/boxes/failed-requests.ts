import type { PageHandle } from '@async/witness';
import { FRAGMENT_PATH_PREFIX } from '../src/vite/fragment-navigation.ts';

/** Fails on every failed request except a page guessed ahead that a press cancelled to have the line to itself. */
export async function expectNoFailedRequests(page: PageHandle) {
	const failed = (await page.networkRequests()).filter(
		({ failedReason, url }) =>
			failedReason !== null &&
			!(failedReason === 'net::ERR_ABORTED' && new URL(url).pathname.startsWith(`${FRAGMENT_PATH_PREFIX}/`)),
	);
	if (failed.length)
		throw new Error(`Expected no failed requests, saw:\n${failed.map((request) => `${request.method} ${request.url} (${request.failedReason})`).join('\n')}`);
}
