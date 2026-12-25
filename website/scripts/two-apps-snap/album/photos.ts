/** What the album writes under a photo: the first frame of each stretch of the hamster's 84-frame loop, and its word. */
const SAYS: readonly [number, string][] = [[72, 'Back to it'], [66, 'Snack'], [54, 'Dizzy'], [42, 'Face first'], [30, 'Airborne!'], [18, 'Uh oh'], [0, 'Running']];

export const says = (frame: number) => SAYS.find(([from]) => frame >= from)?.[1] ?? '';

/** Where a print sits: in the place it landed in, two to a row, a little crooked one of three ways. */
export const spot = (slot: number, id: number) => '--col:' + (slot % 2) + ';--row:' + Math.floor(slot / 2) + ';--tilt:' + ((id % 3) - 1) * 3 + 'deg;';

export const ink = (name: string) => '/examples/ink/shared-snap-' + name + '.svg';

/** Whether a pointer let go over the bin, with a little room round it. */
export function overBin(event: PointerEvent, bin: DOMRect) {
	const inX = event.clientX > bin.left - 8 && event.clientX < bin.right + 8;
	return inX && event.clientY > bin.top - 8 && event.clientY < bin.bottom + 8;
}

/** How far a print has to move from where it is drawn now to drop into the bin's mouth. */
export function intoBin(print: DOMRect, bin: DOMRect) {
	return {
		x: bin.left + bin.width / 2 - (print.left + print.width / 2),
		y: bin.top + bin.height * 0.45 - (print.top + print.height / 2),
	};
}
