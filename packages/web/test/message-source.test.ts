import { expect, test } from 'vitest';
import { marklessMessageSource } from '../src/fns/message-source.ts';

// Every listener on a wrapped message source runs inside the quiet turn a poll's tick opens, and only there.

function countingGraph() {
	let depth = 0;
	return {
		graph: { markQuietStart: () => void depth++, markQuietEnd: () => void depth-- },
		depth: () => depth,
	};
}

const { addEventListener: add, removeEventListener: remove } = EventTarget.prototype;

// The handler property is a prototype accessor that registers natively, as the browser's does.
class FakeSource extends EventTarget {
	#onmessage: ((event: Event) => unknown) | null = null;
	get onmessage() {
		return this.#onmessage;
	}
	set onmessage(listener) {
		if (this.#onmessage) remove.call(this, 'message', this.#onmessage);
		this.#onmessage = listener;
		if (listener) add.call(this, 'message', listener);
	}
	send(type = 'message') {
		this.dispatchEvent(new Event(type));
	}
}

test('onmessage, a message listener and a named event listener each run quietly, and only while they run', () => {
	const { graph, depth } = countingGraph();
	const source = marklessMessageSource({ graph }, new FakeSource());
	const seen: Array<[string, number]> = [];
	const handler = () => seen.push(['onmessage', depth()]);
	source.onmessage = handler;
	source.addEventListener('message', () => seen.push(['message', depth()]));
	source.addEventListener('job', { handleEvent: () => seen.push(['job', depth()]) });
	source.send();
	source.send('job');
	expect(seen).toEqual([
		['onmessage', 1],
		['message', 1],
		['job', 1],
	]);
	expect(depth()).toBe(0);
	expect(source.onmessage).toBe(handler);
});

test('a listener removed with the function the author added stops running', () => {
	const { graph } = countingGraph();
	const source = marklessMessageSource({ graph }, new FakeSource());
	let calls = 0;
	const listener = () => calls++;
	source.addEventListener('message', listener);
	source.send();
	source.removeEventListener('message', listener);
	source.send();
	source.onmessage = listener;
	source.send();
	source.onmessage = null;
	source.send();
	expect(calls).toBe(2);
	expect(source.onmessage).toBeNull();
});

test('a graph with no quiet turn leaves the source untouched', () => {
	const source = new FakeSource();
	expect(marklessMessageSource({}, source)).toBe(source);
	expect(Object.getOwnPropertyNames(source)).toEqual([]);
});
