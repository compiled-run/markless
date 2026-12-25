import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markTime, type ThreadMark } from '../lib/thread-mark.ts';
import { projectBadge } from '../lib/project-badge.ts';
import { newThreadPath, threadListNote, threadRows, type ThreadRow } from '../lib/t3-client.ts';

const mark = (tone: ThreadMark['tone'], since: number): ThreadMark => ({ label: '', tone, shape: '', glyph: '', lines: '', since, recedes: true });
const row = (id: string, instanceId: string): ThreadRow => ({ id, projectId: 'p', projectTitle: '', instanceId, title: `Thread ${id}`, mark: mark('resting', 0), time: '' });

test('a working thread counts its seconds, a resting one says how long ago it changed, a waiting one no time', () => {
	assert.equal(markTime(mark('busy', 1000), 6900), '5s');
	assert.deepEqual([59_000, 61_000, 3_700_000, 90_000_000].map((now) => markTime(mark('resting', 1), now)), ['now', '1m', '1h', '1d']);
	assert.equal(markTime(mark('asks', 0), 5000), '');
});

test('threads keep the order they come in, with their agent\'s mark once the agents are known', () => {
	const provider = { id: 'a', driver: 'x', name: 'Agent A', initials: 'AA', accent: '#123456', ready: true, title: '', backends: [] };
	const threads = [row('1', 'a'), row('2', 'b'), row('3', 'a')];
	assert.deepEqual(threadRows(threads, [provider], '').map((thread) => [thread.id, thread.initials]), [['1', 'AA'], ['2', ''], ['3', 'AA']]);
	assert.deepEqual(threadRows(threads, [], ' THREAD 3 ').map((thread) => [thread.id, thread.agent]), [['3', '']]);
});

test('an empty list says why, and that it is loading before the server has answered', () => {
	assert.equal(threadListNote(0, 0, 'connecting', ''), 'Loading threads...');
	assert.equal(threadListNote(0, 0, 'failed', ''), '');
	assert.equal(threadListNote(0, 0, 'live', ''), 'No projects yet');
	assert.equal(threadListNote(0, 2, 'live', ''), 'No threads yet');
	assert.equal(threadListNote(0, 2, 'live', 'x'), 'No threads found');
	assert.equal(threadListNote(1, 1, 'live', 'x'), '');
});

test('a project has the letters and the colour T3 gives it', () => {
	assert.deepEqual(projectBadge('demo'), { letters: 'DO', width: 12, colour: projectBadge(' DEMO ').colour });
	assert.notEqual(projectBadge('demo').colour, projectBadge('demo-project').colour);
});

test('New thread leads to a page before any project is known', () => {
	assert.equal(newThreadPath(''), '/new');
	assert.equal(newThreadPath('a b'), '/new/a%20b');
});
