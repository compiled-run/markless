import { expect, test } from 'vitest';
import { eventInit } from './forward-events.ts';

test('a forwarded event keeps its plain fields, drops its targets and lands where the frame sits', () => {
	const page = { type: 'pointerdown', clientX: 500, clientY: 300, screenX: 900, button: 0, bubbles: true, cancelable: true, view: {}, target: {}, relatedTarget: null };
	const frame = {} as Window;
	expect(eventInit(page as unknown as Event, frame, 120, 40)).toEqual({
		type: 'pointerdown',
		clientX: 380,
		clientY: 260,
		screenX: 900,
		button: 0,
		bubbles: true,
		cancelable: true,
		view: frame,
		relatedTarget: null,
	});
});
