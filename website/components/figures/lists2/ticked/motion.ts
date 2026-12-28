// Motion read from what the page really did: a line element that kept its job glides from where it was seen; in a line that kept its place, only the new words slide in.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const MS = 200;

/** The drag in progress: the line it started on and the one it is over, where the pointer took hold, whether it has moved, and which phone it is in. */
export const held = { from: -9, to: -9, y: 0, height: 0, moving: false, first: true };

export type Lines = () => HTMLElement[];

/** The lines of one list in the order they stand on screen. */
export function inOrder(all: HTMLElement[] | undefined): HTMLElement[] {
	return (all ?? []).filter((row) => row.isConnected).sort((a, b) => a.offsetTop - b.offsetTop);
}

const words = (row: HTMLElement) => row.querySelector<HTMLElement>('.words-text');

/** Shows a drag in progress: in the first list the lines make room; in the second only the words move, as the page will move them. */
export function preview(first: Lines, second: Lines, from: number, to: number, dy: number): void {
	const shove = (k: number, height: number) => {
		if (k === from) return dy;
		if (k > from && k <= to) return -height;
		if (k < from && k >= to) return height;
		return 0;
	};
	first().forEach((row, k) => {
		row.style.translate = `0 ${shove(k, row.offsetHeight)}px`;
		row.classList.toggle('held', k === from);
	});
	second().forEach((row, k) => {
		const text = words(row);
		if (text) text.style.translate = `0 ${shove(k, row.offsetHeight)}px`;
		row.classList.toggle('held', k === from);
	});
}

export function rest(first: Lines, second: Lines): void {
	for (const row of [...first(), ...second()]) {
		row.style.translate = '';
		row.classList.remove('held');
		const text = words(row);
		if (text) text.style.translate = '';
	}
}

/** Runs `write`, waits for the lists inside `root` to change (or a short while), then clears the drag, animates and calls `done`. */
export function settle(root: HTMLElement | undefined, first: Lines, second: Lines, write: () => void, done: () => void): void {
	const was = new Map(first().map((row) => [row, row.getBoundingClientRect().top] as const));
	const seen = new Map(second().map((row) => [row.dataset.id ?? '', words(row)?.getBoundingClientRect().top ?? 0] as const));
	let ran = false;
	const finish = () => {
		if (ran) return;
		ran = true;
		watch?.disconnect();
		rest(first, second);
		if (!calm()) {
			for (const row of first()) glide(row, (was.get(row) ?? 0) - row.getBoundingClientRect().top);
			for (const row of second()) {
				const text = words(row);
				if (text) glide(text, (seen.get(row.dataset.id ?? '') ?? 0) - text.getBoundingClientRect().top);
			}
		}
		done();
	};
	const watch = root ? new MutationObserver(finish) : undefined;
	watch?.observe(root as HTMLElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-id'] });
	write();
	setTimeout(finish, 300);
}

function glide(element: HTMLElement, by: number): void {
	if (Math.abs(by) < 1) return;
	element.animate({ translate: [`0 ${by}px`, '0 0'] }, { duration: MS, easing: 'ease-out' });
}

/** Focuses a line's grip; after a pointer drop the browser is asked not to draw the keyboard ring. */
export function focusGrip(row: HTMLElement | undefined, byKey: boolean): void {
	const options: FocusOptions & { focusVisible?: boolean } = { focusVisible: byKey };
	row?.querySelector<HTMLElement>('.grip')?.focus(options);
}
