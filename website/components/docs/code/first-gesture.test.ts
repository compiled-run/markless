import { expect, test } from 'vitest';
import { dropGesture, replayGesture, TAKEOVER_EVENT } from './first-gesture.ts';

type Replay = (event?: Event, stageLeft?: number, stageTop?: number) => void;

class Element extends EventTarget {
	focused = false;
	constructor(
		readonly name: string,
		readonly focusable = false,
	) {
		super();
	}
	closest() {
		return this.focusable ? this : null;
	}
	focus() {
		this.focused = true;
	}
}

// A frame lying at (100.5, 40) on the page, whose result is offset 0.25 px right and 0.5 px down of its whole pixel.
function setup(hit: (x: number, y: number) => Element) {
	const points: Array<[number, number]> = [];
	const document = {
		body: { style: { left: '0.25px', top: '0.5px' } },
		elementFromPoint: (x: number, y: number) => (points.push([x, y]), hit(x, y)),
	};
	const frame = {
		contentWindow: { Event },
		contentDocument: document,
		style: { pointerEvents: '' },
		clientLeft: 0,
		clientTop: 0,
		getBoundingClientRect: () => ({ left: 100.5, top: 40 }),
	};
	const box = new EventTarget();
	let replay: Replay | null | undefined;
	box.addEventListener(TAKEOVER_EVENT, (event) => (replay = (event as CustomEvent<Replay | null>).detail));
	return { points, frame: frame as unknown as HTMLIFrameElement, box: box as unknown as HTMLElement, replay: () => replay };
}

const pointer = (type: string, clientX: number, clientY: number) =>
	Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX, clientY });

test('a held press lands at its place on the starter, and the rest of the gesture stays with what it pressed', () => {
	const button = new Element('button', true);
	const page = new Element('page');
	const { points, frame, box, replay } = setup((x) => (x < 50 ? button : page));
	replayGesture(box, frame);
	const seen: string[] = [];
	for (const type of ['pointerdown', 'pointerup', 'click']) button.addEventListener(type, (event) => seen.push(event.type));
	// The starter's stage was at (90, 200) when the reader pressed 20 px in and 30 px down.
	replay()!(pointer('pointerdown', 110, 230), 90, 200);
	replay()!(pointer('pointerup', 300, 230), 90, 200);
	replay()!(pointer('click', 300, 230), 90, 200);
	expect(points[0]).toEqual([20.25, 30.5]);
	expect(seen).toEqual(['pointerdown', 'pointerup', 'click']);
});

test('a gesture still under way lands where the frame now sits, and the page keeps its pointer until it ends', () => {
	const blade = new Element('blade');
	const { points, frame, box, replay } = setup(() => blade);
	replayGesture(box, frame);
	replay()!(pointer('pointerdown', 110, 230), 90, 200);
	replay()!(pointer('pointermove', 150.5, 90));
	expect(points[1]).toEqual([50, 50]);
	expect(frame.style.pointerEvents).toBe('none');
	replay()!();
	expect(frame.style.pointerEvents).toBe('');
});

test('a replayed mousedown focuses what it pressed, unless the code prevented it', () => {
	const button = new Element('button', true);
	const { frame, box, replay } = setup(() => button);
	replayGesture(box, frame);
	button.addEventListener('mousedown', (event) => event.preventDefault(), { once: true });
	replay()!(pointer('mousedown', 110, 230), 90, 200);
	expect(button.focused).toBe(false);
	replay()!(pointer('mousedown', 110, 230), 90, 200);
	expect(button.focused).toBe(true);
});

test('a frame that did not build or runs other code gets nothing', () => {
	const { box, replay } = setup(() => new Element('x'));
	dropGesture(box);
	expect(replay()).toBeNull();
});

test('the frame may capture a replayed touch that has already lifted, and any other capture still fails as it would', () => {
	class PointerEvent extends Event {
		readonly pointerId: number;
		constructor(type: string, init: EventInit & { pointerId: number }) {
			super(type, init);
			this.pointerId = init.pointerId;
		}
	}
	class Node {
		setPointerCapture(id: number) {
			throw new DOMException(`No active pointer ${id}`, 'NotFoundError');
		}
		releasePointerCapture() {}
	}
	const button = new Element('button');
	const { frame, box, replay } = setup(() => button);
	Object.assign(frame.contentWindow!, { PointerEvent, Element: Node });
	replayGesture(box, frame);
	replay()!(Object.assign(new PointerEvent('pointerdown', { pointerId: 7 }), { clientX: 110, clientY: 230 }), 90, 200);
	expect(() => new Node().setPointerCapture(7)).not.toThrow();
	expect(() => new Node().setPointerCapture(8)).toThrow('No active pointer 8');
});
