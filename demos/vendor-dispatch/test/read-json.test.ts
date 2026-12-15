import * as v from 'valibot';
import { afterEach, expect, test, vi } from 'vitest';
import { getJson } from '../lib/read-json.ts';

afterEach(() => vi.unstubAllGlobals());

test('a lost connection reads as plain words, the same in every browser', async () => {
	vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
	await expect(getJson('/api/jobs', v.unknown())).rejects.toThrow(
		/^Could not reach the server\. Check the connection and try again\.$/,
	);
});

test('a read cancelled on purpose stays a cancellation', async () => {
	const cancel = new AbortController();
	cancel.abort();
	const aborted = new DOMException('The operation was aborted', 'AbortError');
	vi.stubGlobal('fetch', () => Promise.reject(aborted));
	await expect(getJson('/api/jobs', v.unknown(), cancel.signal)).rejects.toBe(aborted);
});

test('an error answer without a message reads as plain words, not a status line', async () => {
	vi.stubGlobal('fetch', async () => new Response('<html>', { status: 502 }));
	await expect(getJson('/api/jobs', v.unknown())).rejects.toThrow(
		/^The server could not answer\. Try again\.$/,
	);
});
