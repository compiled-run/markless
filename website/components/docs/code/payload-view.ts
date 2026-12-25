// The payload panel under a block that asked for it: the entry's saved values as its markless/state script would carry them, marked as they change.
import type { PayloadCell } from './protocol.ts';

export type PayloadView = {
	/** The values of run `id`; its first report is what the page loaded with. */
	show(id: number, cells: readonly PayloadCell[]): void;
	/** The edit compiled as `id` did not build: the last run's values stay, marked as from it, until a later run reports. */
	stale(id: number): void;
};

const STALE = 'This edit does not build yet, so these are the values of the last one that did.';

type Change = 'same' | 'changed' | 'new' | 'refused';

/** How each cell differs from what run loaded with, and from the cells of the run before it. */
export function changesOf(cells: readonly PayloadCell[], loaded: readonly PayloadCell[], before: readonly PayloadCell[] | undefined): Change[] {
	const at = new Map(loaded.map((cell) => [cell.graphNodeId, cell.value]));
	const known = new Set(before?.map((cell) => cell.graphNodeId));
	return cells.map((cell) => {
		if (cell.refused) return 'refused';
		if (before && !known.has(cell.graphNodeId)) return 'new';
		return at.get(cell.graphNodeId) === cell.value ? 'same' : 'changed';
	});
}

export function createPayloadView(panel: HTMLElement): PayloadView {
	const scope = [...panel.classList].filter((name) => name !== 'payload');
	const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text?: string) => {
		const element = document.createElement(tag);
		element.className = [name, ...scope].join(' ');
		if (text !== undefined) element.textContent = text;
		return element;
	};
	const list = panel.querySelector<HTMLElement>('[data-code-payload-list]')!;
	const said = panel.querySelector<HTMLElement>('[data-code-payload-said]')!;
	let run = -1;
	let loaded: readonly PayloadCell[] = [];
	let before: readonly PayloadCell[] | undefined;
	let current: readonly PayloadCell[] = [];
	let failed = -1;

	function summary(cells: readonly PayloadCell[], changes: readonly Change[]): string {
		if (cells.length === 0) return 'This component keeps no saved values.';
		const named = (change: Change) => cells.filter((_, index) => changes[index] === change).map((cell) => cell.name);
		const count = `${cells.length} saved ${cells.length === 1 ? 'value' : 'values'}`;
		const changed = named('changed');
		const added = named('new');
		if (added.length > 0) return `${count}; this edit added ${added.join(', ')}.`;
		if (changed.length > 0) return `${count}; ${changed.join(', ')} changed since the page loaded.`;
		return `${count}, as the page loaded them.`;
	}

	return {
		show(id, cells) {
			if (id !== run) {
				before = run < 0 ? undefined : current;
				run = id;
				loaded = cells;
			}
			current = cells;
			const changes = changesOf(cells, loaded, before);
			const fresh = id > failed;
			panel.dataset.state = fresh ? 'built' : 'stale';
			const text = fresh ? summary(cells, changes) : STALE;
			if (said.textContent !== text) said.textContent = text;
			list.replaceChildren(
				...cells.map((cell, index) => {
					const item = make('li', 'payload-cell');
					item.dataset.change = changes[index];
					const head = make('p', 'payload-cell-head');
					head.append(make('code', 'payload-id', cell.graphNodeId));
					const mark = { changed: 'changed since load', new: 'new in this edit', refused: 'cannot be sent', same: '' }[changes[index]!];
					if (mark) head.append(make('span', 'payload-mark', mark));
					item.append(head, make('code', 'payload-value', cell.refused ?? cell.value ?? 'filled in when the page renders'));
					item.append(make('span', 'payload-shown', cell.shownBy.length > 0 ? `shown by ${cell.shownBy.map((tag) => `<${tag}>`).join(', ')}` : 'the view points no element at it'));
					return item;
				}),
			);
		},
		stale(id) {
			failed = Math.max(failed, id);
			panel.dataset.state = 'stale';
			said.textContent = STALE;
		},
	};
}
