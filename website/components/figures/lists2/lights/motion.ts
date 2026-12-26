// Motion read from what the page did in the dark: a row element that kept its man walks from where it stood; a row redrawn with another man inks in where it is.
type Seen = { left: number; id: string | undefined };

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The rows in the order they stand on the page. */
export function inOrder<T extends Node>(rows: readonly T[]): T[] {
	return rows.filter((row) => row.isConnected).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}

/** Runs `write`, waits for the page to change the rows inside `root`, then animates each row from what it was. */
export function walk(root: HTMLElement | undefined, rows: () => HTMLElement[], write: () => void): void {
	const before = new Map(rows().map((row) => [row, { left: row.getBoundingClientRect().left, id: row.dataset.id }]));
	let ran = false;
	const finish = () => {
		if (ran) return;
		ran = true;
		watch?.disconnect();
		if (!calm()) rows().forEach((row, spot) => animate(row, before.get(row), spot));
	};
	const watch = root ? new MutationObserver(finish) : undefined;
	if (root) watch?.observe(root, { childList: true, subtree: true, attributes: true });
	write();
	setTimeout(finish, 400);
}

function animate(row: HTMLElement, was: Seen | undefined, spot: number): void {
	const delay = spot * 90;
	if (!was || was.id !== row.dataset.id) {
		row.querySelector('.person')?.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 520, delay, easing: 'ease-out', fill: 'backwards' });
		return;
	}
	const dx = was.left - row.getBoundingClientRect().left;
	if (Math.abs(dx) < 1) return;
	const time = Math.min(900, 380 + Math.abs(dx) * 1.1);
	row.animate(
		[
			{ transform: `translate(${dx}px, 0)` },
			{ transform: `translate(${dx * 0.66}px, -2%)`, offset: 0.33 },
			{ transform: `translate(${dx * 0.33}px, 0)`, offset: 0.66 },
			{ transform: 'none' },
		],
		{ duration: time, delay: delay / 2, easing: 'ease-in-out', fill: 'backwards' },
	);
}
