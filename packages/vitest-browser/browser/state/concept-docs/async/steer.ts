const columns = 5;

const clamp = (column: number) =>
	Math.max(0, Math.min(columns - 1, column));

// Pressed on the glass: the claw goes over the
// toy under the finger, and follows it.
export function drag(
	event: PointerEvent,
	aim: number,
) {
	const glass = event.currentTarget;
	if (!(glass instanceof HTMLElement)) return aim;
	if (!event.buttons) return aim;
	if (event.type === 'pointerdown')
		glass.setPointerCapture(event.pointerId);
	const box = glass.getBoundingClientRect();
	const x = event.clientX - box.left;
	const share = x / box.width;
	return clamp(Math.floor(share * columns));
}

export function key(
	event: KeyboardEvent,
	aim: number,
) {
	if (
		event.key !== 'ArrowLeft' &&
		event.key !== 'ArrowRight'
	) return aim;
	event.preventDefault();
	const step = event.key === 'ArrowLeft' ? -1 : 1;
	return clamp(aim + step);
}
