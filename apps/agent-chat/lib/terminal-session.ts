// The terminals of the open thread: which there are, where new ones start, and which has the keyboard. After T3 Code's PersistentThreadTerminals.tsx, useChatTerminalActions.ts and terminalFocus.ts (MIT).
import { AuthTerminalOperateScope, AuthTerminalReadScope, sessionGrantsScope, type TerminalAttachInput, type TerminalSummary, ThreadId } from '@t3tools/contracts';
import { isAtomCommandInterrupted, runAtomCommand } from '@t3tools/client-runtime/state/runtime';
import { combineTerminalSessionState, createTerminalEnvironmentAtoms, EMPTY_TERMINAL_BUFFER_STATE, type TerminalSessionState } from '@t3tools/client-runtime/state/terminal';
import { thrownErrorMessage } from '@t3tools/client-runtime/errors';
import { projectScriptCwd, projectScriptRuntimeEnv } from '@t3tools/shared/projectScripts';
import { nextTerminalId } from '@t3tools/shared/terminalLabels';
import { resolveTerminalSessionLabel } from '@t3tools/shared/terminalLabelsCopy';
import * as Cause from 'effect/Cause';
import * as Option from 'effect/Option';
import { AsyncResult, Atom } from 'effect/reactivity';
import { asksBeforeClosing } from './close-question.ts';
import { connectedClient, randomUUID } from './t3-client.ts';
import {
	DRAWER_HEIGHT,
	groupOf,
	MOST_IN_GROUP,
	neighbour,
	saveTerminals,
	savedTerminals,
	type ThreadTerminals,
	withActive,
	withHeight,
	withOpen,
	withoutTerminal,
	withServerList,
	withTerminal,
} from './terminal-layout.ts';
import { labelWithKeys, type TerminalCommand } from './terminal-keys.ts';
import type { TerminalView } from './terminal-view.ts';

export interface TerminalRow {
	readonly id: string;
	readonly label: string;
	readonly isActive: boolean;
	readonly closeLabel: string;
	readonly mayClose: boolean;
}

export interface TerminalGroupRow {
	readonly id: string;
	readonly name: 'Single' | 'Side by side' | 'Stacked';
	readonly isActive: boolean;
	/** The terminal its heading opens. */
	readonly goesTo: string;
	readonly rows: readonly TerminalRow[];
}

export interface TerminalsView {
	readonly threadId: string;
	readonly mayUse: boolean;
	readonly mayOperate: boolean;
	readonly isOpen: boolean;
	/** The drawer stays on the page once it was open, so it opens again as it was. */
	readonly wasOpen: boolean;
	readonly height: number;
	readonly groups: readonly TerminalGroupRow[];
	readonly count: number;
	readonly panes: readonly TerminalRow[];
	readonly direction: 'beside' | 'stacked';
	readonly isFull: boolean;
	/** Whether to close this one is asked; its name stays while the question fades. */
	readonly closing: { readonly isAsked: boolean; readonly id: string; readonly label: string };
}

const NOTHING_ASKED: TerminalsView['closing'] = { isAsked: false, id: '', label: '' };
export const NO_VIEW: TerminalsView = { threadId: '', mayUse: false, mayOperate: false, isOpen: false, wasOpen: false, height: DRAWER_HEIGHT, groups: [], count: 0, panes: [], direction: 'beside', isFull: false, closing: NOTHING_ASKED };

type Client = Awaited<ReturnType<typeof connectedClient>>;
type TerminalAtoms = ReturnType<typeof makeTerminalAtoms>;
const makeTerminalAtoms = (client: Client) => createTerminalEnvironmentAtoms(client.runtime);

interface Kept {
	readonly threadId: string;
	readonly element: HTMLElement;
	isShown: boolean;
	mayOperate: boolean;
	view: TerminalView | undefined;
	isClosed: boolean;
}

// Terminals outlive the page they are on: coming back to a thread finds them as they were, as T3 keeps its last ten threads.
const MOST_THREADS = 10;
const terminals = new Map<string, ThreadTerminals>();
const views = new Map<string, Kept>();
const closingIds = new Map<string, number>();
const atomsOf = new WeakMap<Client['runtime'], TerminalAtoms>();
let recentThreads: string[] = [];
let wanted = '';
let onPage: { readonly threadId: string; readonly show: () => void } | undefined;
let loading: Promise<typeof import('./terminal-view.ts')> | undefined;

const keyOf = (threadId: string, id: string) => JSON.stringify([threadId, id]);

/** Fetches the terminal's code ahead of the press that needs it. */
export function readyTerminals(): Promise<typeof import('./terminal-view.ts')> {
	return (loading ??= import('./terminal-view.ts'));
}

function closeView(key: string): void {
	const kept = views.get(key);
	if (!kept) return;
	kept.isClosed = true;
	kept.view?.close();
	views.delete(key);
}

/** Hidden and shown again within a frame, a terminal's size never changes for the observer it has; a new one always reports it. */
function whenSized(kept: Kept, then: () => void): void {
	const seen = new ResizeObserver(() => {
		if (kept.element.clientHeight === 0) return;
		seen.disconnect();
		then();
	});
	seen.observe(kept.element);
}

export function isInTerminal(target: EventTarget | null | undefined): boolean {
	return target instanceof Node && [...views.values()].some((kept) => kept.element.contains(target));
}

export interface TerminalsSession {
	run(command: TerminalCommand): void;
	activate(id: string): void;
	/** Opens the drawer on one terminal, also one nobody here has shown yet. */
	reveal(id: string): void;
	askToClose(id: string): void;
	answerClose(isConfirmed: boolean): void;
	resizeDrawer(height: number): void;
	/** Shows a terminal in an element of the page until it leaves. */
	place(node: HTMLElement, id: string): () => void;
	view(id: string): TerminalView | undefined;
	label(id: string): string;
	stop(): void;
}

export function openTerminals(origin: string, threadId: string, onView: (view: TerminalsView) => void): TerminalsSession {
	const id = ThreadId.make(threadId);
	let client: Client | undefined;
	let atoms: TerminalAtoms | undefined;
	let isStopped = false;
	let wasOpen = false;
	let closing = NOTHING_ASKED;
	let summaries: readonly TerminalSummary[] | null = null;
	let place: { readonly project: string; readonly worktree: string | null } | null = null;
	let grants = { read: false, operate: false };
	const waiting = new Set<() => void>();
	const stops: (() => void)[] = [];

	recentThreads = [threadId, ...recentThreads.filter((each) => each !== threadId)].slice(0, MOST_THREADS);
	for (const [key, kept] of views) if (!recentThreads.includes(kept.threadId)) closeView(key);

	const mine = () => terminals.get(threadId) ?? savedTerminals(threadId);
	const summaryOf = (terminalId: string) => summaries?.find((each) => each.terminalId === terminalId);
	const label = (terminalId: string) => resolveTerminalSessionLabel(terminalId, summaryOf(terminalId));

	const row = (terminalId: string): TerminalRow => {
		const isActive = terminalId === mine().layout.activeId;
		const closeLabel = isActive ? labelWithKeys(`Close ${label(terminalId)}`, 'close') : `Close ${label(terminalId)}`;
		return { id: terminalId, label: label(terminalId), isActive, closeLabel, mayClose: grants.operate };
	};

	const show = () => {
		if (isStopped) return;
		const { layout } = mine();
		wasOpen ||= layout.isOpen;
		const active = groupOf(layout, layout.activeId);
		const panes = active?.ids ?? [];
		for (const [key, kept] of views) {
			if (kept.threadId !== threadId) continue;
			const isShown = layout.isOpen && panes.some((each) => keyOf(threadId, each) === key);
			if (kept.isShown !== isShown) {
				kept.isShown = isShown;
				if (isShown && kept.element.clientHeight === 0) whenSized(kept, () => kept.view?.setShown(kept.isShown));
				else kept.view?.setShown(isShown);
			}
			if (kept.mayOperate !== grants.operate) {
				kept.mayOperate = grants.operate;
				kept.view?.setOperable(grants.operate);
			}
		}
		onView({
			threadId,
			mayUse: grants.read || grants.operate,
			mayOperate: grants.operate,
			isOpen: layout.isOpen,
			wasOpen,
			height: layout.height,
			groups: layout.groups.map((group) => ({
				id: group.id,
				name: group.ids.length === 1 ? 'Single' : group.direction === 'stacked' ? 'Stacked' : 'Side by side',
				isActive: group === active,
				goesTo: group === active ? layout.activeId : group.ids[0]!,
				rows: group.ids.map(row),
			})),
			count: layout.ids.length,
			panes: panes.map(row),
			direction: active?.direction ?? 'beside',
			isFull: panes.length >= MOST_IN_GROUP,
			closing,
		});
	};
	const change = (next: ThreadTerminals) => {
		terminals.set(threadId, next);
		saveTerminals(threadId, next);
		// A kept terminal can end while its thread is not on the page, or is there again under a new session.
		if (onPage?.threadId === threadId) onPage.show();
	};

	/** The newest wish wins; one that cannot be met yet waits for the terminal to be on the page. */
	const settleFocus = () => {
		const kept = views.get(wanted);
		if (!kept || !kept.isShown || !kept.mayOperate) return;
		if (kept.element.clientHeight === 0) return whenSized(kept, settleFocus);
		// A view that is not shown yet takes no focus, and this can run before the observer that shows it.
		kept.view?.setShown(true);
		kept.element.focus({ preventScroll: true });
		kept.view?.focus();
		if (kept.element.contains(document.activeElement)) wanted = '';
	};
	const focusActive = () => {
		const { isOpen, activeId } = mine().layout;
		wanted = isOpen && activeId ? keyOf(threadId, activeId) : '';
		settleFocus();
	};

	const launchPlace = () => {
		if (place === null) return null;
		const cwd = projectScriptCwd({ project: { cwd: place.project }, worktreePath: place.worktree });
		return { cwd, worktreePath: place.worktree, env: projectScriptRuntimeEnv({ project: { cwd: place.project }, worktreePath: place.worktree }) };
	};

	const launch = (as: 'new' | 'beside' | 'stacked') => {
		const at = launchPlace();
		if (!client || !atoms || at === null || !grants.operate) return;
		const before = mine();
		if (as !== 'new' && (groupOf(before.layout, before.layout.activeId)?.ids.length ?? 0) >= MOST_IN_GROUP) return;
		const taken = [...(summaries ?? []).map((each) => each.terminalId), ...before.layout.ids, ...closingIds.keys()];
		// Without the server's list a plain number could name a terminal nobody here has seen.
		const terminalId = nextTerminalId(taken, summaries === null ? randomUUID() : undefined);
		const { worktreePath, ...rest } = at;
		void runAtomCommand(client.registry, atoms.open, { environmentId: client.environmentId, input: { threadId: id, terminalId, ...rest, ...(worktreePath === null ? {} : { worktreePath }) } });
		change(withTerminal(before, terminalId, as));
		focusActive();
	};

	const toggle = () => {
		const { layout } = mine();
		if (layout.isOpen) {
			change(withOpen(mine(), false));
			wanted = '';
			return;
		}
		if (!grants.read && !grants.operate) return;
		if (layout.ids.length === 0 && grants.operate) {
			// A terminal the server already has, from another window or a script, comes before a new one.
			const free = (summaries ?? []).filter((each) => !closingIds.has(each.terminalId));
			const existing = free.find((each) => each.hasRunningSubprocess) ?? free[0];
			if (!existing) return launch('new');
			change(withTerminal(mine(), existing.terminalId, 'new'));
		} else change(withOpen(mine(), true));
		focusActive();
	};

	const end = (terminalId: string) => {
		if (!client || !atoms || !grants.operate) return;
		const { registry, environmentId } = client;
		const target = { threadId: id, terminalId };
		const { close, write } = atoms;
		closingIds.set(terminalId, (closingIds.get(terminalId) ?? 0) + 1);
		void runAtomCommand(registry, close, { environmentId, input: { ...target, deleteHistory: true } })
			.then((result) => {
				if (result._tag !== 'Failure' || isAtomCommandInterrupted(result)) return undefined;
				return runAtomCommand(registry, write, { environmentId, input: { ...target, data: 'exit\n' } });
			})
			.finally(() => {
				const left = (closingIds.get(terminalId) ?? 1) - 1;
				if (left > 0) closingIds.set(terminalId, left);
				else closingIds.delete(terminalId);
			});
		closeView(keyOf(threadId, terminalId));
		change(withoutTerminal(mine(), terminalId));
	};

	const sessionAtom = (input: TerminalAttachInput): Atom.Atom<TerminalSessionState> => {
		const { environmentId, session } = client!;
		const { attach, observe, metadata } = atoms!;
		const summary = Atom.make((get) => {
			const list = AsyncResult.getOrElse(get(metadata({ environmentId, input: null })), () => null);
			return list?.find((each) => each.threadId === threadId && each.terminalId === input.terminalId) ?? null;
		});
		return Atom.make((get): TerminalSessionState => {
			const signedIn = get(session.sessionStateAtom(environmentId));
			const grant = (scope: Parameters<typeof sessionGrantsScope>[1]) => signedIn._tag === 'Success' && sessionGrantsScope(signedIn.value, scope);
			const read = grant(AuthTerminalReadScope);
			const stream = grant(AuthTerminalOperateScope)
				? get(attach({ environmentId, input }))
				: read
					? get(observe({ environmentId, input: { threadId: id, terminalId: input.terminalId } }))
					: null;
			const state = combineTerminalSessionState(read ? get(summary) : null, stream === null ? EMPTY_TERMINAL_BUFFER_STATE : AsyncResult.getOrElse(stream, () => EMPTY_TERMINAL_BUFFER_STATE));
			if (stream?._tag !== 'Failure') return state;
			return { ...state, status: 'error', error: thrownErrorMessage(Cause.squash(stream.cause)) ?? 'The terminal could not be opened.' };
		});
	};

	const fill = async (kept: Kept, terminalId: string) => {
		const at = launchPlace();
		if (!client || !atoms || at === null || kept.view || kept.isClosed) return;
		const { registry, environmentId } = client;
		const { write, resize } = atoms;
		const target = { threadId: id, terminalId };
		const summary = summaryOf(terminalId);
		const cwd = summary?.cwd ?? at.cwd;
		const worktreePath = summary ? summary.worktreePath : at.worktreePath;
		const session = sessionAtom({
			...target,
			cwd,
			...(worktreePath === null ? {} : { worktreePath }),
			env: projectScriptRuntimeEnv({ project: { cwd: place!.project }, worktreePath }),
		});
		// Attached while the terminal's own code still loads.
		const unmount = registry.mount(session);
		try {
			const { openTerminalView } = await readyTerminals();
			if (kept.isClosed) return;
			const view = await openTerminalView(kept.element, {
				registry,
				environmentId,
				threadId,
				terminalId,
				folder: cwd,
				sessionAtom: session,
				mayOperate: () => kept.mayOperate,
				isShown: () => kept.isShown,
				write: (input) => runAtomCommand(registry, write, { environmentId, input: { ...target, ...input } }, { reportFailure: false }),
				resize: (cols, rows) => runAtomCommand(registry, resize, { environmentId, input: { ...target, cols, rows } }, { reportFailure: false }),
				onSized: settleFocus,
				onEnd: () => {
					const hadFocus = kept.element.contains(document.activeElement);
					end(terminalId);
					if (hadFocus) focusActive();
				},
			});
			if (kept.isClosed) return view.close();
			kept.view = view;
			if (kept.element.contains(document.activeElement)) view.focus();
			settleFocus();
		} catch (error) {
			if (!kept.isClosed) kept.element.textContent = `${thrownErrorMessage(error) ?? 'The terminal could not be shown'}. Close and reopen the terminal to retry.`;
		} finally {
			unmount();
		}
	};

	onPage = { threadId, show };
	show();
	void connectedClient(origin).then((connected) => {
		if (isStopped) return;
		client = connected;
		const { registry, environmentId, shell, session, threadState, runtime } = connected;
		let made = atomsOf.get(runtime);
		if (!made) atomsOf.set(runtime, (made = makeTerminalAtoms(connected)));
		atoms = made;
		const placeAtom = Atom.make((get) => {
			const projection = AsyncResult.getOrElse(get(threadState.stateAtom(environmentId, id)), () => null);
			const open = projection === null ? undefined : Option.getOrUndefined(projection.data);
			const project = Option.getOrUndefined(get(shell.stateValueAtom(environmentId)).snapshot)?.projects.find((each) => each.id === open?.thread.projectId);
			return open === undefined || project === undefined ? null : { project: project.workspaceRoot, worktree: open.thread.worktreePath };
		}).pipe(Atom.withEquality<typeof place>((a, b) => a?.project === b?.project && a?.worktree === b?.worktree));
		const grantsAtom = Atom.make((get) => {
			const signedIn = get(session.sessionStateAtom(environmentId));
			const grant = (scope: Parameters<typeof sessionGrantsScope>[1]) => signedIn._tag === 'Success' && sessionGrantsScope(signedIn.value, scope);
			return { read: grant(AuthTerminalReadScope), operate: grant(AuthTerminalOperateScope) };
		}).pipe(Atom.withEquality<typeof grants>((a, b) => a.read === b.read && a.operate === b.operate));
		const listAtom = Atom.make((get) => {
			if (!get(grantsAtom).read) return null;
			const feed = get(made.metadataFeed({ environmentId, input: null }));
			return feed._tag === 'Success' ? feed.value : null;
		});
		const byNumber = new Intl.Collator(undefined, { numeric: true }).compare;
		stops.push(
			registry.subscribe(grantsAtom, (next) => { grants = next; show(); }, { immediate: true }),
			registry.subscribe(
				listAtom,
				(feed) => {
					if (feed === null) return;
					const next = feed.terminals.filter((each) => each.threadId === threadId).toSorted((a, b) => byNumber(a.terminalId, b.terminalId));
					const isSame = summaries?.length === next.length && next.every((each, index) => each === summaries![index]);
					summaries = next;
					if (isSame && mine().seen.snapshotId === feed.snapshotId) return;
					const active = mine().layout.activeId;
					change(withServerList(mine(), next.map((each) => each.terminalId), feed.snapshotId));
					for (const key of views.keys()) if (views.get(key)!.threadId === threadId && !mine().layout.ids.some((each) => keyOf(threadId, each) === key)) closeView(key);
					if (active !== mine().layout.activeId && document.activeElement === document.body) focusActive();
				},
				{ immediate: true },
			),
			registry.subscribe(
				placeAtom,
				(next) => {
					place = next;
					if (next !== null) for (const fillNow of waiting) fillNow();
				},
				{ immediate: true },
			),
		);
	});

	return {
		run(command) {
			const { layout } = mine();
			if (command === 'toggle') toggle();
			else if (command === 'close') { if (layout.activeId) this.askToClose(layout.activeId); }
			else if (command === 'previous' || command === 'next') this.activate(neighbour(layout, command === 'next' ? 1 : -1));
			else launch(command);
		},
		activate(terminalId) {
			if (terminalId !== mine().layout.activeId) change(withActive(mine(), terminalId));
			focusActive();
		},
		reveal(terminalId) {
			change(mine().layout.ids.includes(terminalId) ? withOpen(withActive(mine(), terminalId), true) : withTerminal(mine(), terminalId, 'new'));
			focusActive();
		},
		askToClose(terminalId) {
			if (!grants.operate) return;
			if (!asksBeforeClosing()) {
				end(terminalId);
				return focusActive();
			}
			closing = { isAsked: true, id: terminalId, label: label(terminalId) };
			show();
		},
		answerClose(isConfirmed) {
			const asked = closing;
			closing = { ...asked, isAsked: false };
			if (asked.isAsked && isConfirmed) end(asked.id);
			else show();
			focusActive();
		},
		resizeDrawer: (height) => change(withHeight(mine(), height)),
		place(node, terminalId) {
			const key = keyOf(threadId, terminalId);
			let kept = views.get(key);
			if (!kept) {
				const element = document.createElement('div');
				element.tabIndex = -1;
				element.className = 'terminal-screen';
				kept = { threadId, element, isShown: true, mayOperate: grants.operate, view: undefined, isClosed: false };
				views.set(key, kept);
			}
			const here = kept;
			node.append(here.element);
			const onPress = () => {
				if (terminalId !== mine().layout.activeId) this.activate(terminalId);
			};
			// A program that follows the mouse has taken the right click already, so no menu opens over it.
			const onMenu = (event: Event) => {
				if (event.defaultPrevented) event.stopPropagation();
			};
			node.addEventListener('pointerdown', onPress, { capture: true });
			here.element.addEventListener('contextmenu', onMenu);
			const fillNow = () => {
				waiting.delete(fillNow);
				void fill(here, terminalId);
			};
			if (place === null) waiting.add(fillNow);
			else fillNow();
			show();
			settleFocus();
			return () => {
				node.removeEventListener('pointerdown', onPress, { capture: true });
				here.element.removeEventListener('contextmenu', onMenu);
				waiting.delete(fillNow);
				if (here.element.parentNode !== node && here.element.parentNode !== null) return;
				here.isShown = false;
				here.view?.setShown(false);
				here.element.remove();
			};
		},
		view: (terminalId) => views.get(keyOf(threadId, terminalId))?.view,
		label,
		stop() {
			isStopped = true;
			if (onPage?.show === show) onPage = undefined;
			for (const stop of stops) stop();
		},
	};
}
