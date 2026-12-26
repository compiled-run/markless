// Dragging the crown sideways turns it: every 4 px is one of the crown drawing's eight frames, and seven frames grind one pinch.
export const FRAMES = 8;
export const FRAMES_PER_PINCH = 7;
const FRAME_PX = 4;

type Press = PointerEvent & { currentTarget: HTMLElement };
type Grip = { x: number; frames: number };

const grips = new WeakMap<Element, Grip>();
const dragged = new WeakSet<Element>();

export function grip(event: Press) {
	if (event.button !== 0) return;
	event.currentTarget.setPointerCapture(event.pointerId);
	dragged.delete(event.currentTarget);
	grips.set(event.currentTarget, { x: event.clientX, frames: 0 });
}

/** The frames the crown turned since the last move, and the pinches they ground. */
export function turn(event: Press) {
	const held = grips.get(event.currentTarget);
	if (!held) return { frames: 0, pinches: 0 };
	const frames = Math.trunc((event.clientX - held.x) / FRAME_PX);
	if (frames === 0) return { frames: 0, pinches: 0 };
	held.x += frames * FRAME_PX;
	dragged.add(event.currentTarget);
	const before = Math.floor(held.frames / FRAMES_PER_PINCH);
	held.frames += Math.abs(frames);
	return { frames, pinches: Math.floor(held.frames / FRAMES_PER_PINCH) - before };
}

export function letGo(event: Press) {
	grips.delete(event.currentTarget);
}

/** A click that ends a drag grinds nothing more; a tap, Enter or Space grinds one pinch. */
export function tapped(target: Element) {
	return !dragged.delete(target);
}

/** The crown turning one pinch's worth, frame by frame, from where it stands. */
export function spin(ridges: HTMLElement, from: number) {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	const at = (frame: number) => `${(((frame % FRAMES) + FRAMES) % FRAMES) * (100 / (FRAMES - 1))}% 0`;
	const steps = Array.from({ length: FRAMES_PER_PINCH + 1 }, (_, step) => ({ backgroundPosition: at(from + step), easing: 'steps(1, end)' }));
	ridges.animate(steps, { duration: 320 });
}
