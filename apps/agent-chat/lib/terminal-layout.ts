// Which terminals a thread's drawer holds, how they are split, and how that follows the server. After T3 Code's terminalUiStateStore.ts (MIT).
export interface TerminalGroup {
	readonly id: string;
	readonly ids: readonly string[];
	readonly direction: 'beside' | 'stacked';
}

export interface TerminalLayout {
	readonly isOpen: boolean;
	readonly height: number;
	/** In the order they were made; the list beside the terminals follows it. */
	readonly ids: readonly string[];
	readonly activeId: string;
	readonly groups: readonly TerminalGroup[];
}

export interface ThreadTerminals {
	readonly layout: TerminalLayout;
	/** The server's last list. A terminal that leaves it has ended; one it never named may still be starting. */
	readonly seen: { readonly ids: readonly string[]; readonly snapshotId: string | symbol | undefined };
	/** Closed here, so a list sent before the close must not bring them back. */
	readonly dismissed: readonly string[];
}

export const DRAWER_HEIGHT = 280;
export const MOST_IN_GROUP = 4;
const EMPTY_LAYOUT: TerminalLayout = { isOpen: false, height: DRAWER_HEIGHT, ids: [], activeId: '', groups: [] };
const NOTHING_SEEN: ThreadTerminals['seen'] = { ids: [], snapshotId: undefined };
export const NO_TERMINALS: ThreadTerminals = { layout: EMPTY_LAYOUT, seen: NOTHING_SEEN, dismissed: [] };

export function groupOf(layout: TerminalLayout, id: string): TerminalGroup | undefined {
	return layout.groups.find((group) => group.ids.includes(id));
}

function withLayout(before: ThreadTerminals, layout: TerminalLayout): ThreadTerminals {
	return { ...before, layout };
}

function sorted(groups: readonly TerminalGroup[], ids: readonly string[]): TerminalGroup[] {
	const rank = (group: TerminalGroup) => Math.min(...group.ids.map((id) => ids.indexOf(id)));
	return groups.toSorted((a, b) => rank(a) - rank(b));
}

export function withOpen(before: ThreadTerminals, isOpen: boolean): ThreadTerminals {
	return withLayout(before, { ...before.layout, isOpen });
}

export function withHeight(before: ThreadTerminals, height: number): ThreadTerminals {
	return withLayout(before, { ...before.layout, height });
}

export function withActive(before: ThreadTerminals, id: string): ThreadTerminals {
	return before.layout.ids.includes(id) ? withLayout(before, { ...before.layout, activeId: id }) : before;
}

/** Puts a terminal in the drawer and opens it: on its own, or splitting the active one. */
export function withTerminal(before: ThreadTerminals, id: string, as: 'new' | 'beside' | 'stacked'): ThreadTerminals {
	const { layout } = before;
	const target = as === 'new' ? undefined : groupOf(layout, layout.activeId);
	if (target !== undefined && target.ids.length >= MOST_IN_GROUP) return before;
	const isKnown = layout.ids.includes(id);
	const ids = isKnown ? layout.ids : [...layout.ids, id];
	const others = layout.groups.map((group) => ({ ...group, ids: group.ids.filter((each) => each !== id) }));
	const groups =
		target === undefined
			? [...others, { id: `group-${id}`, ids: [id], direction: 'beside' as const }]
			: others.map((group) => {
					if (group.id !== target.id) return group;
					const after = group.ids.indexOf(layout.activeId) + 1;
					return { ...group, ids: group.ids.toSpliced(after, 0, id), direction: as === 'stacked' ? ('stacked' as const) : ('beside' as const) };
				});
	return {
		layout: { ...layout, isOpen: true, ids, activeId: id, groups: sorted(groups.filter((group) => group.ids.length > 0), ids) },
		// A list from before this one was placed speaks of an earlier terminal with the same name.
		seen: isKnown ? before.seen : { ...before.seen, ids: before.seen.ids.filter((each) => each !== id) },
		dismissed: before.dismissed.filter((each) => each !== id),
	};
}

function without(layout: TerminalLayout, id: string): TerminalLayout {
	if (!layout.ids.includes(id)) return layout;
	const ids = layout.ids.filter((each) => each !== id);
	if (ids.length === 0) return EMPTY_LAYOUT;
	const group = groupOf(layout, id)?.ids ?? [];
	const at = group.indexOf(id);
	const next = group[at + 1] ?? group[at - 1] ?? ids[Math.min(layout.ids.indexOf(id), ids.length - 1)]!;
	const groups = layout.groups.map((each) => ({ ...each, ids: each.ids.filter((one) => one !== id) })).filter((each) => each.ids.length > 0);
	return { ...layout, ids, activeId: layout.activeId === id ? next : layout.activeId, groups: sorted(groups, ids) };
}

export function withoutTerminal(before: ThreadTerminals, id: string): ThreadTerminals {
	return { ...before, layout: without(before.layout, id), dismissed: [...new Set([...before.dismissed, id])] };
}

/** Follows the server's list: takes in terminals made elsewhere and drops the ones that ended. */
export function withServerList(before: ThreadTerminals, serverIds: readonly string[], snapshotId?: string | symbol): ThreadTerminals {
	// A server that restarted starts with an empty list, before its old terminals are attached again.
	const ended = before.seen.snapshotId === snapshotId ? before.seen.ids.filter((id) => !serverIds.includes(id)) : [];
	const { activeId } = before.layout;
	const added = serverIds.filter((id) => !before.dismissed.includes(id) && !before.layout.ids.includes(id));
	let layout: TerminalLayout = {
		...before.layout,
		ids: [...before.layout.ids, ...added],
		activeId: activeId || (added[0] ?? ''),
		groups: [...before.layout.groups, ...added.map((id) => ({ id: `group-${id}`, ids: [id], direction: 'beside' as const }))],
	};
	for (const id of ended.toSorted((a, b) => Number(a === activeId) - Number(b === activeId))) layout = without(layout, id);
	return { ...before, layout, seen: { ids: serverIds, snapshotId } };
}

/** The next terminal in the order on screen, wrapping at both ends; '' when there is no other. */
export function neighbour(layout: TerminalLayout, step: 1 | -1): string {
	const order = layout.groups.flatMap((group) => group.ids);
	const at = order.indexOf(layout.activeId);
	return at === -1 || !layout.isOpen ? '' : (order.at((at + step) % order.length) ?? '');
}

/** The tallest the drawer may be: the message box must stay below the header. */
export function tallestDrawer(room: { readonly window: number; readonly column: number; readonly header: number; readonly composer: number }): number {
	const byWindow = Math.max(SHORTEST_DRAWER, Math.floor(room.window * 0.75));
	return room.column === 0 ? byWindow : Math.min(byWindow, Math.max(0, room.column - room.header - room.composer));
}

export const SHORTEST_DRAWER = 180;

const KEY = 'agent-chat:terminals';

export function parseTerminals(text: string | null): Record<string, ThreadTerminals> {
	try {
		const saved = JSON.parse(text ?? '{}') as Record<string, Partial<ThreadTerminals>>;
		return Object.fromEntries(Object.entries(saved).map(([threadId, each]) => [threadId, { layout: { ...EMPTY_LAYOUT, ...each.layout }, seen: { ...NOTHING_SEEN, ...each.seen }, dismissed: [] }]));
	} catch {
		return {};
	}
}

function read(): Record<string, ThreadTerminals> {
	try {
		return parseTerminals(localStorage.getItem(KEY));
	} catch {
		return {};
	}
}

export function savedTerminals(threadId: string): ThreadTerminals {
	return read()[threadId] ?? NO_TERMINALS;
}

/** Reads what is there first, because another window may have changed its own thread. */
export function saveTerminals(threadId: string, { layout, seen }: ThreadTerminals): void {
	const { [threadId]: _, ...others } = read();
	const isEmpty = layout.ids.length === 0 && !layout.isOpen;
	// A list named by a symbol belongs to this page's connection only.
	const kept = { layout, ...(typeof seen.snapshotId === 'string' ? { seen } : {}) };
	try {
		localStorage.setItem(KEY, JSON.stringify(isEmpty ? others : { ...others, [threadId]: kept }));
	} catch {
		// A browser that refuses storage keeps the layout for this visit only.
	}
}
