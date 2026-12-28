import type { PageHandle } from '@async/witness';
import { FRAGMENT_PATH_PREFIX } from '../src/vite/fragment-navigation.ts';

const WAIT = { timeoutMs: 10_000 };

/** Rests the pointer on the link to `path` until its page has arrived, so no later press cancels a fetch of it. */
export async function fetchAhead(page: PageHandle, path: string): Promise<void> {
	await page.hover(`a[href="${path}"]`, WAIT);
	const deadline = Date.now() + WAIT.timeoutMs;
	while (Date.now() < deadline) {
		const asked = (await page.networkRequests()).filter(
			({ url }) => new URL(url).pathname === FRAGMENT_PATH_PREFIX + path,
		);
		if (asked.some((request) => request.status === 200 && request.endTimeMs !== null && request.failedReason === null)) return;
		await new Promise((resolve) => setTimeout(resolve, 50));
	}
	throw new Error(`Expected ${path} to be fetched when the pointer rests on its link.`);
}
