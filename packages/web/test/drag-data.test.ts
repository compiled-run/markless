import { expect, test } from 'vitest';
import { compileInlineResumerSources } from '../../bundler/src/inline-resumer.ts';
import { createInlineDragDataSource } from '../src/inline/drag-data.ts';

const minified = await compileInlineResumerSources({ debug: false, executionLog: 'never' });

type Listener = (event: object) => void;

/** Runs a page's drag script over one container holding one host. */
function boot(source: string, { woken = false } = {}) {
	const listeners = new Map<string, Listener>();
	const arrivals: object[] = [];
	const loads: string[] = [];
	const script = { getAttribute: () => '/build/resume.js' };
	const root: Record<string, unknown> = {
		querySelector: () => script,
		...(woken ? { __marklessDelegatedDispatch: true } : {}),
	};
	const host = { closest: (selector: string) => (selector.includes('async-container') ? root : host) };
	const plain = { closest: () => null };
	const global = {} as { __mDrag?: true };
	const load = (url: string) => {
		loads.push(url);
		return Promise.resolve({ resumeContainerEvent: (input: object) => void arrivals.push(input) });
	};
	// The page's own loader is an import(), which this fake document cannot answer.
	const own = source.slice(0, source.lastIndexOf('",')) + '",__load);';
	const run = () =>
		// eslint-disable-next-line @typescript-eslint/no-implied-eval
		new Function('globalThis', 'addEventListener', '__load', own)(
			global,
			(type: string, listener: Listener) => {
				if (listeners.has(type)) throw new Error(`${type} is listened for twice`);
				listeners.set(type, listener);
			},
			load,
		);
	run();
	return { run, root, host, plain, arrivals, loads, fire: (type: string, event: object) => listeners.get(type)!(event) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

test('only a page whose records name a drag or a drop serves the script', () => {
	expect(createInlineDragDataSource(['click', 'dragover', 'pointerdown'])).toBe('');
	expect(createInlineDragDataSource(['click', 'dragstart'])).not.toBe('');
	expect(createInlineDragDataSource(['drop'])).not.toBe('');
});

test.each([
	['authored', undefined],
	['minified', minified.dragData],
] as const)('%s: a pointer over something draggable wakes its page once, before the drag', async (_name, drag) => {
	const page = boot(createInlineDragDataSource(['dragstart'], drag));

	page.fire('pointerover', { target: page.plain });
	expect(page.loads).toEqual([]);

	page.fire('pointerover', { target: page.host });
	page.fire('pointerover', { target: page.host });
	await settle();
	expect(page.loads).toEqual(['/build/resume.js']);
	expect(page.arrivals).toEqual([{ root: page.root, event: 0, element: page.host }]);
});

test('a page already awake is left alone', async () => {
	const page = boot(createInlineDragDataSource(['dragstart']), { woken: true });
	page.fire('pointerover', { target: page.host });
	await settle();
	expect(page.loads).toEqual([]);
});

test.each([
	['authored', undefined],
	['minified', minified.dragData],
] as const)('%s: the drag data is read while the browser is still sending the event', (_name, drag) => {
	const page = boot(createInlineDragDataSource(['drop'], drag));
	for (const type of ['dragstart', 'drop']) {
		let reads = 0;
		page.fire(type, {
			get dataTransfer() {
				reads += 1;
				return {};
			},
		});
		expect(reads).toBe(1);
	}
});

test('content streamed in later brings no second listener', () => {
	const page = boot(createInlineDragDataSource(['dragstart']));
	expect(() => page.run()).not.toThrow();
});
