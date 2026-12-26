// Motion read from what the page really did: an element that kept its man walks from where it stood; an element built new, or redrawn with another man, inks in where it is.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runs `write`, waits for the DOM inside `root` to change (or a short while, if nothing does) and for the frame after, then animates and calls `done`. */
export function settle(root: HTMLElement | undefined, rows: () => HTMLElement[], write: () => void, done: () => void): void {
	const before = new Map(rows().map((row) => [row, { rect: row.getBoundingClientRect(), id: row.dataset.id }] as const));
	let ran = false;
	const finish = () => {
		if (ran) return;
		ran = true;
		watch?.disconnect();
		requestAnimationFrame(() => {
			if (!calm()) for (const row of rows()) animate(row, before.get(row));
			done();
		});
	};
	const watch = root ? new MutationObserver(finish) : undefined;
	watch?.observe(root as HTMLElement, { childList: true, subtree: true, attributes: true });
	write();
	setTimeout(finish, 400);
}

function animate(row: HTMLElement, was: { rect: DOMRect; id: string | undefined } | undefined): void {
	if (!was || was.id !== row.dataset.id) {
		row.querySelector('.person')?.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 420, easing: 'ease-out' });
		return;
	}
	const dx = was.rect.left - row.getBoundingClientRect().left;
	if (Math.abs(dx) < 1) return;
	const time = Math.min(700, 260 + Math.abs(dx) * 1.2);
	row.animate(
		[
			{ transform: `translate(${dx}px, 0)` },
			{ transform: `translate(${dx * 0.5}px, -3%)`, offset: 0.5 },
			{ transform: 'none' },
		],
		{ duration: time, easing: 'ease-in-out' },
	);
}

/** The sticker slaps on: big, then pressed flat at its tilt. */
export function pin(sticker: Element | null | undefined): void {
	if (!sticker || calm()) return;
	sticker.animate([{ scale: '1.8', opacity: 0 }, { scale: '0.9', opacity: 1, offset: 0.7 }, { scale: '1' }], { duration: 260, easing: 'ease-out' });
}
