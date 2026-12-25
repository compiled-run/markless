import assert from 'node:assert/strict';
import { test } from 'node:test';
import { threadSync } from '../lib/thread-sync.ts';

test('a thread that has not arrived is loading, never empty', () => {
	for (const status of ['empty', 'cached', 'synchronizing'] as const) assert.equal(threadSync(status, false, '').phase, 'loading');
});

test('shown messages stay while newer ones are fetched, and say when that failed', () => {
	assert.equal(threadSync('cached', true, '').phase, 'syncing');
	assert.equal(threadSync('synchronizing', true, 'offline').phase, 'failed');
	assert.equal(threadSync('live', true, '').phase, 'none');
});

test('a thread that cannot be loaded says so', () => {
	assert.deepEqual(threadSync('empty', false, 'Thread not found'), { phase: 'lost', text: 'Thread not found' });
	assert.equal(threadSync('deleted', false, '').phase, 'lost');
});
