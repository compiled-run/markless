// Motion read from what the page really did: a row element that moved slides from where it stood; a row that kept its place but now shows someone else slides that person in from where they sat at the same table.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

type Seen = { rect: DOMRect; id: string | undefined };

/** The rows in the order the page shows them. */
export function inOrder<T extends Element>(all: T[] | undefined): T[] {
	return (all ?? []).filter((row) => row.isConnected).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}

/** Runs `write`, waits for the DOM inside `root` to change (or a short while), then slides each moved diner from where they sat and calls `done`. */
export function settle(root: HTMLElement | undefined, rows: () => HTMLElement[], write: () => void, done: () => void): void {
	const before = new Map<HTMLElement, Seen>(rows().map((row) => [row, { rect: bodyOf(row).getBoundingClientRect(), id: row.dataset.id }]));
	const byId = new Map<string, DOMRect>();
	for (const [row, seen] of before) byId.set(row.dataset.layer + ':' + seen.id, seen.rect);
	let ran = false;
	const finish = () => {
		if (ran) return;
		ran = true;
		watch?.disconnect();
		requestAnimationFrame(() => {
			if (!calm()) for (const row of rows()) slide(row, before.get(row), byId);
			done();
		});
	};
	const watch = root ? new MutationObserver(finish) : undefined;
	watch?.observe(root as HTMLElement, { childList: true, subtree: true, attributes: true });
	write();
	setTimeout(finish, 300);
}

const bodyOf = (row: HTMLElement): Element => row.querySelector('.person') ?? row;

function slide(row: HTMLElement, was: Seen | undefined, byId: Map<string, DOMRect>): void {
	const now = bodyOf(row).getBoundingClientRect();
	const same = was && was.id === row.dataset.id;
	const from = same ? was.rect : byId.get(row.dataset.layer + ':' + row.dataset.id);
	if (!from) return;
	const dx = from.left - now.left;
	if (Math.abs(dx) < 1) return;
	const target = same ? row : bodyOf(row);
	target.animate(
		[{ transform: `translate(${dx}px, 0)` }, { transform: `translate(${dx * 0.5}px, -2%)`, offset: 0.5 }, { transform: 'none' }],
		{ duration: 200, easing: 'ease-in-out' },
	);
}
