// How wide the Changes panel and its file list may be, as in T3 Code: the chat and the code beside them always keep a readable column.
export interface Limits {
	readonly min: number;
	readonly max: number;
}

export const PANEL_WIDTH = 540;
const PANEL_MIN = 360;
const CHAT_MIN = 360;
const FILES_WIDTH = 256;
const FILES_MIN = 160;
const FILES_MAX = 560;
const CODE_MIN = 256;

export function clampWidth(width: number, { min, max }: Limits): number {
	return Math.round(Math.max(min, Math.min(max, width)));
}

/** `row` is the width the panel shares with the chat; 0 while it has not been measured. */
export function panelLimits(row: number, view: number): Limits {
	if (row === 0) return { min: PANEL_MIN, max: Number.MAX_SAFE_INTEGER };
	return { min: PANEL_MIN, max: Math.max(PANEL_MIN, Math.min(Math.floor(view * 0.7), Math.floor(row) - CHAT_MIN)) };
}

/** The file list's width until someone picks one: 256 pixels, or less in a narrow panel. */
export function filesWidth(row: number): number {
	return row === 0 ? FILES_WIDTH : Math.round(Math.max(FILES_MIN, Math.min(FILES_WIDTH, row * 0.4)));
}

export function filesLimits(row: number): Limits {
	if (row === 0) return { min: FILES_MIN, max: FILES_MAX };
	return { min: FILES_MIN, max: Math.max(FILES_MIN, Math.min(FILES_MAX, Math.max(row - CODE_MIN, filesWidth(row)))) };
}

/** Where a key sends the edge, or null for a key that is not its own. The panel is on the right, so Left makes it wider. */
export function widthByKey(key: string, width: number, limits: Limits): number | null {
	if (key === 'ArrowLeft') return clampWidth(width + 16, limits);
	if (key === 'ArrowRight') return clampWidth(width - 16, limits);
	if (key === 'Home') return limits.min;
	if (key === 'End') return limits.max;
	return null;
}

export interface Row {
	readonly width: number;
	readonly view: number;
}

/** Tells the width of the row an element sits in, now and whenever it changes. */
export function watchRow(node: HTMLElement, onRow: (row: Row) => void): () => void {
	const observer = new ResizeObserver(([entry]) => {
		// A hidden row measures 0 and says nothing about the room there is.
		if (entry && entry.contentRect.width > 0) onRow({ width: entry.contentRect.width, view: window.innerWidth });
	});
	observer.observe(node.parentElement!);
	return () => observer.disconnect();
}
