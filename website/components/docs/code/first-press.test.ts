import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, test } from 'vitest';
import { TAKEOVER_EVENT } from './first-gesture.ts';

function starter() {
	const stage = { inert: true, getBoundingClientRect: () => ({ left: 10, right: 110, top: 30, bottom: 70 }) };
	const attributes = new Map([['aria-pressed', 'false']]);
	const toggle = {
		getBoundingClientRect: () => ({ left: 10, right: 40, top: 30, bottom: 70 }),
		getAttribute: (name: string) => attributes.get(name),
		setAttribute: (name: string, value: string) => attributes.set(name, value),
	};
	const block = Object.assign(new EventTarget(), {
		closest() { return this; },
		querySelector: () => stage,
		toggleAttribute() {},
		removeAttribute() {},
	});
	const send = (type: string, clientX: number) =>
		block.dispatchEvent(Object.assign(new Event(type), { clientX, clientY: 48, pointerId: 1 }));
	const seen: string[] = [];
	const replay = (event?: PointerEvent, left = 0) => seen.push(event ? `${event.type} ${event.clientX - left}` : 'end');
	const ready = (detail: typeof replay | null = replay) => block.dispatchEvent(new CustomEvent(TAKEOVER_EVENT, { detail }));
	runInNewContext(readFileSync(new URL('../../../public/first-press.js', import.meta.url), 'utf8'), {
		document: {
			elementFromPoint: (x: number) => stage.inert ? null : { closest: () => x < 40 ? toggle : null },
		},
		addEventListener: block.addEventListener.bind(block),
		removeEventListener: block.removeEventListener.bind(block),
	});
	return { send, seen, ready, stage, toggle };
}

test('an independent toggle shows the click immediately and stays inert, even on a second click', () => {
	const { send, stage, toggle } = starter();
	for (const pressed of ['true', 'false']) {
		send('pointerdown', 20);
		expect(stage.inert).toBe(true);
		expect(toggle.getAttribute('aria-pressed')).not.toBe(pressed);
		send('pointerup', 20);
		send('click', 20);
		expect(toggle.getAttribute('aria-pressed')).toBe(pressed);
	}
});

test('releasing off the button neither previews nor replays a click', () => {
	const { send, seen, ready, toggle } = starter();
	send('pointerdown', 20);
	send('pointerup', 75);
	send('click', 75);
	ready();
	expect(toggle.getAttribute('aria-pressed')).toBe('false');
	expect(seen).toEqual(['pointerdown 10', 'pointerup 65', 'end']);
});

test('keeps two presses at different places, including one released after the frame takes over', () => {
	const { send, seen, ready } = starter();
	send('pointerdown', 20);
	send('pointerup', 20);
	send('click', 20);
	send('pointerdown', 75);
	ready();
	send('pointerup', 75);
	send('click', 75);
	expect(seen).toEqual(['pointerdown 10', 'pointerup 10', 'click 10', 'end', 'pointerdown 65', 'pointerup 75', 'click 75', 'end']);
});

test('scrolling over the starter does not consume a later tap', () => {
	const { send, seen, ready } = starter();
	send('pointerdown', 26);
	send('pointercancel', 26);
	send('pointerdown', 50);
	send('pointerup', 50);
	send('click', 50);
	ready();
	expect(seen).toEqual(['pointerdown 40', 'pointerup 40', 'click 40', 'end']);
});

test('a failed frame discards the queue and stops listening for the release', () => {
	const { send, seen, ready } = starter();
	send('pointerdown', 20);
	send('pointerup', 20);
	send('click', 20);
	send('pointerdown', 50);
	ready(null);
	send('pointerup', 50);
	send('click', 50);
	ready();
	expect(seen).toEqual([]);
});
