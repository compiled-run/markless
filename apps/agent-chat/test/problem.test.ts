import assert from 'node:assert/strict';
import { test } from 'node:test';
import { problemOf } from '../lib/problem.ts';

test('an agent\'s JSON answer is shown by its message, and in full when asked for', () => {
	const body = JSON.stringify({ type: 'error', error: { type: 'overloaded', message: 'Overloaded' } });
	const problem = problemOf('run', body);
	assert.deepEqual([problem.short, problem.text, problem.isLong], ['Overloaded', body, true]);
});

test('plain text stays as it is, and only a long one can be opened', () => {
	assert.deepEqual([problemOf('run', '[1, 2]').short, problemOf('run', 'No such branch').isLong], ['[1, 2]', false]);
	assert.equal(problemOf('run', 'x'.repeat(181)).isLong, true);
	assert.equal(problemOf('run', 'one\ntwo').isLong, true);
});

test('the same words from another run are another problem', () => {
	assert.notEqual(problemOf('run-1', 'Failed').key, problemOf('run-2', 'Failed').key);
});
