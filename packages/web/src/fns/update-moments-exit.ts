import { exitFor, report, type ListExit } from './update-moments.ts';

type DropRow = (row: never, repeat: never) => unknown;
type Away = { readonly row: Element; readonly parent: Node; readonly after: Node[]; readonly leaving: boolean };

// Rows out of their list while the repeat places rows, waiting to go back where they were.
const away: Away[] = [];
// Rows still running their exit, per list parent.
const held = new WeakMap<Node, Set<Element>>();
const watched = new WeakSet<Node>();
let queued = false;

const takeOut = (row: Element, parent: Node, leaving: boolean): void => {
	const after: Node[] = [];
	for (let node = row.nextSibling; node; node = node.nextSibling) after.push(node);
	away.push({ row, parent, after, leaving });
};

function putBack(): void {
	for (const { row, parent, after, leaving } of away.splice(0)) {
		if (!leaving && !held.get(parent)?.has(row)) continue;
		parent.insertBefore(row, after.find((node) => node.parentNode === parent) ?? null);
		if (leaving) holdLeaving(row, parent);
	}
}

/**
 * The part a page with exit handlers spreads over its row mint. The repeat calls `dropRow`, removes
 * the row and places the rows that stay, all in one go; only then, a microtask later and before paint,
 * is a leaving row put back where it was and handed to its exit handler, so it keeps its own place in
 * the page order and never shifts the staying rows. A row whose handler answers something awaitable
 * stays, inert, until the promise settles.
 */
export function marklessExitParts<Parts extends { readonly dropRow?: DropRow }>(parts: Parts): Parts & { dropRow: DropRow } {
	return {
		...parts,
		dropRow: (row: never, repeat: never) => {
			parts.dropRow?.(row, repeat);
			const element = row as Element;
			const parent = element.parentNode;
			if (element.nodeType !== 1 || !parent || !exitFor(parent)) return;
			takeOut(element, parent, true);
			if (!queued) queueMicrotask(() => ((queued = false), putBack()));
			queued = true;
		},
	};
}

function holdLeaving(row: Element, parent: Node): void {
	const list = exitFor(parent);
	if (!list) return;
	let answer: unknown;
	try {
		answer = list.exit(row);
	} catch (error) {
		report(error);
	}
	if (typeof (answer as PromiseLike<unknown> | undefined)?.then !== 'function') return void row.remove();
	(row as HTMLElement).inert = true;
	let rows = held.get(parent);
	if (!rows) held.set(parent, (rows = new Set()));
	rows.add(row);
	watchHeld(parent, list);
	const leave = () => (rows.delete(row), row.remove());
	(answer as PromiseLike<unknown>).then(leave, (error: unknown) => (leave(), report(error)));
}

// The repeat takes an element it does not know for content after its rows, so a held row is out of the list while the next change lands.
function watchHeld(parent: Node, list: ListExit): void {
	if (watched.has(parent)) return;
	watched.add(parent);
	// Runs ahead of the moments: the rows are back before any after moment runs.
	list.beforeMoments = () => void (held.get(parent)?.size && list.graph.pendingFlush?.()?.then(putBack));
	// Subscribed after the moments: the rows go out once every before moment has measured them.
	list.graph.subscribe({
		id: `exit-held:${list.rows.graphNodeId}:${list.rows.path.join('.')}`,
		...list.rows,
		code: () => Promise.resolve(),
		run() {
			const out = [...(held.get(parent) ?? [])].filter((row) => row.parentNode === parent);
			for (const row of out) takeOut(row, parent, false);
			for (const row of out) parent.removeChild(row);
		},
	});
}
