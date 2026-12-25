import assert from 'node:assert/strict';
import { test } from 'node:test';
import { threadIntents } from '../lib/thread-intent.ts';

test('a thread is held once the pointer rests on it, and let go a second after it left', (t) => {
	t.mock.timers.enable({ apis: ['setTimeout'] });
	const log: string[] = [];
	const intent = threadIntents((_origin, id) => (log.push(`+${id}`), () => log.push(`-${id}`)));
	intent.rest('here', 'a');
	t.mock.timers.tick(100);
	intent.leave('a');
	intent.rest('here', 'b');
	t.mock.timers.tick(150);
	assert.deepEqual(log, ['+b']);
	intent.leave('b');
	t.mock.timers.tick(900);
	intent.rest('here', 'b');
	t.mock.timers.tick(500);
	assert.deepEqual(log, ['+b']);
	intent.leave('b');
	t.mock.timers.tick(1000);
	assert.deepEqual(log, ['+b', '-b']);
});

test('a press holds at once, but not before the server is known', () => {
	const log: string[] = [];
	const intent = threadIntents((_origin, id) => (log.push(id), () => {}));
	intent.press('', 'a');
	assert.deepEqual(log, []);
	intent.press('here', 'a');
	intent.press('here', 'a');
	assert.deepEqual(log, ['a']);
});
