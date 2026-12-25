// The changed files as folders. After T3 Code's file tree: folders in the order of their first file, a chain of single folders on one row.
import type { DiffFileRow } from './diff-session.ts';

export interface TreeRow {
	readonly key: string;
	readonly name: string;
	/** Empty for a folder. */
	readonly status: DiffFileRow['status'] | '';
	readonly rows: readonly TreeRow[];
}

interface Folder {
	readonly path: string;
	readonly name: string;
	readonly entries: (Folder | DiffFileRow)[];
}

const isFile = (entry: Folder | DiffFileRow): entry is DiffFileRow => 'status' in entry;

function rowOf(entry: Folder | DiffFileRow): TreeRow {
	if (isFile(entry)) return { key: entry.key, name: entry.name, status: entry.status, rows: [] };
	const [only] = entry.entries;
	if (entry.entries.length === 1 && only && !isFile(only)) return rowOf({ ...only, name: `${entry.name}/${only.name}` });
	return { key: entry.path, name: entry.name, status: '', rows: entry.entries.map(rowOf) };
}

export function treeRows(files: readonly DiffFileRow[]): readonly TreeRow[] {
	const root: Folder = { path: '', name: '', entries: [] };
	const folders = new Map<string, Folder>([['', root]]);
	for (const file of files) {
		let parent = root;
		for (const name of file.folder.split('/').filter(Boolean)) {
			const path = `${parent.path}${name}/`;
			let folder = folders.get(path);
			if (!folder) {
				folder = { path, name, entries: [] };
				folders.set(path, folder);
				parent.entries.push(folder);
			}
			parent = folder;
		}
		parent.entries.push(file);
	}
	return root.entries.map(rowOf);
}

export function folderKeys(rows: readonly TreeRow[]): string[] {
	return rows.flatMap((row) => (row.status === '' ? [row.key, ...folderKeys(row.rows)] : []));
}

/** A row that can be seen: its folders are all open. */
export interface ShownRow {
	readonly key: string;
	readonly name: string;
	readonly status: TreeRow['status'];
	readonly at: number;
	readonly level: number;
	readonly position: number;
	readonly siblings: number;
	readonly isOpen: boolean;
}

export function shownRows(rows: readonly TreeRow[], closed: readonly string[]): readonly ShownRow[] {
	const isClosed = new Set(closed);
	const shown: ShownRow[] = [];
	const add = (level: number, siblings: readonly TreeRow[]) => {
		siblings.forEach((row, index) => {
			const isOpen = row.status === '' && !isClosed.has(row.key);
			shown.push({ key: row.key, name: row.name, status: row.status, at: shown.length, level, position: index + 1, siblings: siblings.length, isOpen });
			if (isOpen) add(level + 1, row.rows);
		});
	};
	add(1, rows);
	return shown;
}

export const ROW_HEIGHT = 24;
const SPARE_ROWS = 12;
const MARGIN = 6;

/** The rows in view and a few around them; a change of ten thousand files draws no more. */
export function rowsInView(rows: readonly ShownRow[], top: number, height: number): readonly ShownRow[] {
	const first = Math.max(0, Math.floor(top / ROW_HEIGHT) - SPARE_ROWS);
	return rows.slice(first, Math.ceil((top + height) / ROW_HEIGHT) + SPARE_ROWS);
}

/** What a key does on the row at `at`: goes to a row, or opens, closes or picks this one. */
export function treeKey(rows: readonly ShownRow[], at: number, key: string): { readonly to: number } | 'toggle' | 'press' | null {
	const row = rows[at];
	const last = rows.length - 1;
	if (key === 'ArrowDown') return { to: Math.min(last, at + 1) };
	if (key === 'ArrowUp') return { to: Math.max(0, at - 1) };
	if (key === 'Home') return { to: 0 };
	if (key === 'End') return { to: last };
	if (!row) return null;
	if (key === 'Enter' || key === ' ') return 'press';
	const isFolder = row.status === '';
	if (key === 'ArrowRight' && isFolder) return row.isOpen ? { to: at + 1 } : 'toggle';
	if (key === 'ArrowLeft') {
		if (isFolder && row.isOpen) return 'toggle';
		return { to: Math.max(0, rows.findLastIndex((each, index) => index < at && each.level < row.level)) };
	}
	return null;
}

/** Scrolls a list just far enough to show one of its rows. */
export function showRow(list: HTMLElement, at: number): void {
	const top = at * ROW_HEIGHT;
	if (top < list.scrollTop) list.scrollTop = top;
	const bottom = top + ROW_HEIGHT + 2 * MARGIN;
	if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
}
