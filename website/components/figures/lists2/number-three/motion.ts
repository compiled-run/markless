// Motion read from what the page really did: an element that moved slides from where it stood; an element that kept its place but now shows someone else slides that person in from where he was.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

type Seen = { rect: DOMRect; id: string | undefined; slot: number };

const shift = (row: HTMLElement) => Number.parseFloat(getComputedStyle(row).translate) || 0;

/** The rows in the order the page shows them. */
export function inOrder<T extends Element>(all: T[] | undefined): T[] {
	return (all ?? []).filter((row) => row.isConnected).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}

/** Runs `write`, waits for the rows inside `root` to change order (or a short while), then slides each moved person from where he was and calls `done`. */
export function settle(root: HTMLElement | undefined, rows: () => HTMLElement[], write: () => void, done: () => void, arrived?: () => void): void {
	const before = new Map<HTMLElement, Seen>(
		rows().map((row) => {
			const rect = row.getBoundingClientRect();
			return [row, { rect, id: row.dataset.id, slot: rect.left - shift(row) }];
		}),
	);
	const byId = new Map<string, DOMRect>();
	// A neighbour may still be easing aside when the reader lets go: slide from where each one is when the rows move.
	const sight = () => {
		for (const [row, seen] of before) {
			seen.rect = new DOMRect(seen.slot + shift(row), seen.rect.top, seen.rect.width, seen.rect.height);
			if (seen.id && row.dataset.layer === 'people') byId.set(seen.id, seen.rect);
		}
	};
	const order = () => rows().map((row) => row.dataset.layer + ':' + row.dataset.id).join();
	const was = order();
	let ran = false;
	// A style write is a mutation too, and it lands before the page has moved the rows.
	const finish = (records?: MutationRecord[]) => {
		if (ran || (records && order() === was)) return;
		ran = true;
		watch?.disconnect();
		requestAnimationFrame(() => {
			sight();
			arrived?.();
			if (!calm()) for (const row of rows()) slide(row, before.get(row), byId);
			done();
		});
	};
	const watch = root ? new MutationObserver(finish) : undefined;
	watch?.observe(root as HTMLElement, { childList: true, subtree: true, attributes: true });
	write();
	setTimeout(() => finish(), 300);
}

function slide(row: HTMLElement, was: Seen | undefined, byId: Map<string, DOMRect>): void {
	if (row.dataset.layer !== 'people') return;
	const now = row.getBoundingClientRect();
	const same = was && was.id === row.dataset.id;
	const from = same ? was.rect : byId.get(row.dataset.id ?? '');
	if (!from) return;
	const dx = from.left - now.left;
	if (Math.abs(dx) < 1) return;
	const target = same ? row : (row.querySelector('.person') ?? row);
	target.animate(
		[{ transform: `translate(${dx}px, 0)` }, { transform: `translate(${dx * 0.5}px, -2%)`, offset: 0.5 }, { transform: 'none' }],
		{ duration: 200, easing: 'ease-in-out' },
	);
}

/** Inks an arrow in from its slip upward. */
export function inkIn(path: Element | null | undefined): void {
	if (!path || calm()) return;
	path.animate([{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 200, easing: 'ease-out' });
}
