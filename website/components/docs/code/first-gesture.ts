// Replays in a block's result frame the press or drag the reader began on its inert starter, which public/first-press.js held.
import { eventInit } from './forward-events.ts';

/** What public/first-press.js listens for on the block: a replayer once the frame shows, or null when nothing may be replayed. */
export const TAKEOVER_EVENT = 'codetakeover';

/** Replays one event of the gesture; called with no event once the gesture is over. */
type Replay = (event?: Event, stageLeft?: number, stageTop?: number) => void;

const FOCUSABLE = 'button, input, select, textarea, summary, a[href], [tabindex], [contenteditable=""], [contenteditable="true"]';

/** Drops a held gesture: the frame did not build, or it shows code other than the starter's. */
export function dropGesture(box: HTMLElement): void {
	box.dispatchEvent(new CustomEvent(TAKEOVER_EVENT, { bubbles: true, detail: null }));
}

/**
 * Hands the frame, which now lies exactly where the starter was, the gesture held on the starter and the rest of
 * one still under way. A held event keeps the starter's place at the time it happened, so a scroll since moves nothing.
 */
export function replayGesture(box: HTMLElement, frame: HTMLIFrameElement): void {
	const view = frame.contentWindow;
	const document = frame.contentDocument;
	if (!view || !document) return dropGesture(box);
	let pressed: Element | undefined;
	const replay: Replay = (event, stageLeft, stageTop) => {
		// The page keeps a pointer pressed on it, so the frame cannot capture it; until it is released the page passes it on.
		frame.style.pointerEvents = event ? 'none' : '';
		if (!event) return;
		let dx: number;
		let dy: number;
		if (stageLeft === undefined || stageTop === undefined) {
			const outer = frame.getBoundingClientRect();
			dx = outer.left + frame.clientLeft;
			dy = outer.top + frame.clientTop;
		} else {
			// The frame starts on the whole pixel before the starter's stage and offsets its result by the rest (frame.ts place()).
			dx = stageLeft - (Number.parseFloat(document.body.style.left) || 0);
			dy = stageTop - (Number.parseFloat(document.body.style.top) || 0);
		}
		const init = eventInit(event, view, dx, dy);
		const under = document.elementFromPoint(init.clientX as number, init.clientY as number);
		// The pressed element keeps the rest of the gesture, as a touch's target does and a captured mouse's.
		const target = event.type === 'pointerdown' || !pressed ? under : pressed;
		if (!target) return;
		if (event.type === 'pointerdown') pressed = target;
		const kinds = view as unknown as Record<string, typeof Event | undefined>;
		const copy = new (kinds[event.constructor.name] ?? kinds.Event!)(event.type, init);
		if ('starterTarget' in event) Object.assign(copy, { starterTarget: event.starterTarget });
		const pointerId = (copy as Partial<PointerEvent>).pointerId;
		if (event.type === 'pointerdown' && pointerId !== undefined) forgiveCapture(view, pointerId);
		target.dispatchEvent(copy);
		if (event.type === 'mousedown' && !copy.defaultPrevented)
			target.closest<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
	};
	box.dispatchEvent(new CustomEvent(TAKEOVER_EVENT, { bubbles: true, detail: replay }));
}

/**
 * Lets the frame's code capture a replayed pointer that has already lifted (a tap held before the takeover): the browser
 * would throw, though the replay already keeps the gesture on what it pressed. Any other capture is untouched.
 */
function forgiveCapture(view: Window, pointerId: number): void {
	const element = (view as unknown as { Element?: typeof Element }).Element?.prototype;
	if (!element) return;
	for (const name of ['setPointerCapture', 'releasePointerCapture'] as const) {
		const real = element[name];
		element[name] = function (id) {
			try {
				real.call(this, id);
			} catch (error) {
				if (id !== pointerId || (error as DOMException).name !== 'NotFoundError') throw error;
			}
		};
	}
}
