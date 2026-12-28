import { expect, test } from 'vitest';
import { marklessInList } from '../src/fns/handler-list.ts';

const failed = async (): Promise<void> => {
	throw new Error('not sent');
};

test('a handler that fails late ends its own list, for that event and element only', async () => {
	const event = { type: 'click' };
	const [button, form] = [{}, {}];
	const run = () => 'ran';

	await expect(marklessInList({ event, element: button }, 'list', failed)).rejects.toThrow(
		'not sent',
	);

	expect(marklessInList({ event, element: button }, 'list', run)).toBeUndefined();
	expect(marklessInList({ event, element: button }, 'other list', run)).toBe('ran');
	expect(marklessInList({ event, element: form }, 'list', run)).toBe('ran');
	expect(marklessInList({ event: { type: 'click' }, element: button }, 'list', run)).toBe('ran');
});

test('a visible list is told apart by its element, since each handler gets its own event object', async () => {
	const element = {};
	await expect(
		marklessInList({ event: { type: 'visible' }, element }, 'list', failed),
	).rejects.toThrow();
	expect(
		marklessInList({ event: { type: 'visible' }, element }, 'list', () => 'ran'),
	).toBeUndefined();
});

test('a handler that succeeds, now or later, leaves the list running and keeps its answer', async () => {
	const context = { event: { type: 'click' }, element: {} };
	expect(marklessInList(context, 'list', () => 1)).toBe(1);
	expect(await marklessInList(context, 'list', async () => 2)).toBe(2);
	expect(marklessInList(context, 'list', () => 3)).toBe(3);
});
