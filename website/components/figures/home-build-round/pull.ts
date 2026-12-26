import { capture } from '../ink/pointer.ts';

export type Pull = { pointer: number; start: number; scale: number; distance: number };

export function take(event: PointerEvent, width: number, axis: 'x' | 'y' = 'x'): Pull | null {
	if (!event.isPrimary || event.button !== 0 || !(event.currentTarget instanceof HTMLElement))
		return null;
	capture(event);
	return {
		pointer: event.pointerId,
		start: axis === 'x' ? event.clientX : event.clientY,
		scale: width / event.currentTarget.getBoundingClientRect().width,
		distance: 0,
	};
}

export function shift(pull: Pull, to: number, min: number, max: number) {
	const distance = Math.max(min, Math.min((to - pull.start) * pull.scale, max));
	return { ...pull, distance };
}

export function slide(from: number, by: number, span: number) {
	return Math.min(1, Math.max(0, from + by / span));
}
