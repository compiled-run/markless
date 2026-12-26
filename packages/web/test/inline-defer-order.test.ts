import { afterEach, expect, test, vi } from 'vitest';
import { PROTOCOL_IDLE_EVENT_NAME } from '@markless/serializer';
import { createMarklessDefer } from '../src/inline/defer.ts';

afterEach(() => vi.unstubAllGlobals());

test('hosts that wait behind a press start in page order when its queue lands between two idle tasks', () => {
	const tasks: Array<() => void> = [];
	const started: string[] = [];
	const hosts = [{ id: 'one' }, { id: 'two' }];
	const root = {
		__mClock: { idle: (run: () => void) => tasks.push(run), frame: (run: () => void) => run() },
		__marklessDelegatedDispatch: true,
		querySelectorAll: () => hosts,
	} as Record<string, unknown>;
	vi.stubGlobal('document', {
		readyState: 'complete',
		currentScript: { getAttribute: () => '/build/resume.js' },
		createTreeWalker: () => ({ nextNode: () => null }),
	});
	const defer = createMarklessDefer(() => Promise.reject(new Error('unused')), '', '', '', 'm\\:on', '');
	defer(root as unknown as Element, 'idle', 0, PROTOCOL_IDLE_EVENT_NAME);

	tasks.shift()!();
	tasks.shift()!();
	root.__marklessDispatch = (input: { readonly element: { readonly id: string } }) =>
		void started.push(input.element.id);
	while (tasks.length > 0) tasks.shift()!();

	expect(started).toEqual(['one', 'two']);
});
