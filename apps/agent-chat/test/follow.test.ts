import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toEnd, whereReaderWent } from '../lib/follow.ts';

function conversation() {
	const box = { scrollHeight: 2000, clientHeight: 800, scrollTop: 0, scrollTo: ({ top }: { top: number }) => (box.scrollTop = Math.min(top, box.scrollHeight - box.clientHeight)) };
	return box;
}

test('a conversation that grew before its scroll event came is still followed', () => {
	const box = conversation();
	toEnd(box as unknown as HTMLElement);
	box.scrollHeight = 2600;
	assert.equal(whereReaderWent(box as unknown as HTMLElement), 'nowhere');
});

test('a move upwards is the reader leaving, and the way back down to the end is the reader returning', () => {
	const box = conversation();
	const node = box as unknown as HTMLElement;
	toEnd(node);
	box.scrollTop = 900;
	assert.equal(whereReaderWent(node), 'away');
	box.scrollTop = 1000;
	assert.equal(whereReaderWent(node), 'nowhere');
	box.scrollTop = 1170;
	assert.equal(whereReaderWent(node), 'end');
});

test('a conversation that shrank and grew again under the browser is still followed, unless the reader turned the wheel', () => {
	const box = conversation();
	const node = box as unknown as HTMLElement;
	toEnd(node);
	box.scrollTop = 700;
	box.scrollHeight = 2300;
	assert.equal(whereReaderWent(node), 'nowhere');
});
