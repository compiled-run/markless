// Motion read from what the page did while the room was empty: a row element that kept its man walks back in from the door; a row redrawn with another man inks in where it stands.
type Seen = { left: number; id: string | undefined };

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The rows in the order they stand on the page. */
export function inOrder<T extends Node>(rows: readonly T[]): T[] {
	return rows.filter((row) => row.isConnected).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}

/** Runs `write`, waits for the page to change the rows inside `root`, then brings each row back in from `door` (a page x). */
export function comeBack(root: HTMLElement | undefined, rows: () => HTMLElement[], door: number, write: () => void): void {
	const before = new Map(rows().map((row) => [row, { left: row.getBoundingClientRect().left, id: row.dataset.id }]));
	let ran = false;
	const finish = () => {
		if (ran) return;
		ran = true;
		watch?.disconnect();
		if (!calm()) rows().forEach((row, spot) => animate(row, before.get(row), spot, door));
	};
	const watch = root ? new MutationObserver(finish) : undefined;
	if (root) watch?.observe(root, { childList: true, subtree: true, attributes: true });
	write();
	setTimeout(finish, 400);
}

function animate(row: HTMLElement, was: Seen | undefined, spot: number, door: number): void {
	const delay = spot * 200;
	if (!was || was.id !== row.dataset.id) {
		row.querySelector('.person')?.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 560, delay, easing: 'ease-out', fill: 'backwards' });
		return;
	}
	const box = row.getBoundingClientRect();
	const dx = door - (box.left + box.width / 2);
	row.animate(
		[
			{ transform: `translate(${dx}px, 0)`, opacity: 0 },
			{ transform: `translate(${dx * 0.85}px, -1.5%)`, opacity: 1, offset: 0.15 },
			{ transform: `translate(${dx * 0.5}px, 0)`, offset: 0.5 },
			{ transform: `translate(${dx * 0.2}px, -1.5%)`, offset: 0.8 },
			{ transform: 'none', opacity: 1 },
		],
		{ duration: 900, delay, easing: 'linear', fill: 'backwards' },
	);
}

/** The disguise lands on a face: big, then pressed into place. */
export function don(kit: Element | null | undefined): void {
	if (!kit || calm()) return;
	kit.animate([{ scale: '1.9', opacity: 0 }, { scale: '0.92', opacity: 1, offset: 0.7 }, { scale: '1' }], { duration: 300, easing: 'ease-out' });
}
