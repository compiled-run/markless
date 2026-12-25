// One terminal on screen: T3's Ghostty surface, the server session it shows, and what is typed into it. After T3 Code's ThreadTerminalDrawer.tsx (MIT).
import { DEFAULT_CODE_FONT_SIZE, type EnvironmentId, TerminalProcessChangedError, type TerminalWriteInput } from '@t3tools/contracts';
import { thrownErrorMessage } from '@t3tools/client-runtime/errors';
import { type AtomCommandResult, isAtomCommandInterrupted, squashAtomCommandFailure } from '@t3tools/client-runtime/state/runtime';
import { INITIAL_TERMINAL_OUTPUT_CURSOR, type TerminalSessionState } from '@t3tools/client-runtime/state/terminal';
import { isTerminalUrl } from '@t3tools/terminal-ghostty/links';
import { GhosttyTerminalSurface, type TerminalFindMatch } from '@t3tools/terminal-ghostty/surface';
import * as Schema from 'effect/Schema';
import type { Atom, AtomRegistry } from 'effect/reactivity';
import { copyText } from './copy-text.ts';
import { terminalInputWriter } from './terminal-input.ts';
import { isFindKey, shellKeys, terminalCommand } from './terminal-keys.ts';
import { writeNote, writeOutput } from './terminal-output.ts';
import { quotedLines } from './terminal-quotes.ts';
import { terminalTheme } from './terminal-theme.ts';

export interface TerminalSource {
	readonly registry: AtomRegistry.AtomRegistry;
	readonly environmentId: EnvironmentId;
	readonly threadId: string;
	readonly terminalId: string;
	readonly folder: string;
	readonly sessionAtom: Atom.Atom<TerminalSessionState>;
	readonly mayOperate: () => boolean;
	readonly isShown: () => boolean;
	readonly write: (input: Omit<TerminalWriteInput, 'threadId' | 'terminalId'>) => Promise<AtomCommandResult<unknown, unknown>>;
	readonly resize: (cols: number, rows: number) => Promise<AtomCommandResult<unknown, unknown>>;
	/** The terminal has a size on the page again, so it can take the keyboard. */
	readonly onSized: () => void;
	readonly onEnd: () => void;
}

export interface FindCount {
	readonly at: number;
	readonly total: number;
}

export interface TerminalSelection {
	readonly raw: string;
	readonly text: string;
	readonly lineStart: number;
	readonly lineEnd: number;
}

export interface TerminalView {
	setShown(isShown: boolean): void;
	setOperable(mayOperate: boolean): void;
	focus(): void;
	selection(): TerminalSelection | null;
	copy(): Promise<void>;
	paste(): Promise<void>;
	selectAll(): void;
	clearSelection(): void;
	toLatest(): void;
	find(typed: string): FindCount;
	findNext(isForward: boolean): FindCount;
	endFind(): void;
	close(): void;
}

const isOtherProcess = Schema.is(TerminalProcessChangedError);

/** Names one running shell as attached; a new name has not been told the size of this screen yet. */
function runningShell(session: TerminalSessionState, mayOperate: boolean): string | null {
	return mayOperate && session.version > 0 && session.status === 'running' ? `${session.output.generation}:${session.attachGeneration}` : null;
}

export async function openTerminalView(mount: HTMLElement, source: TerminalSource): Promise<TerminalView> {
	const { registry, sessionAtom } = source;
	const now = () => registry.get(sessionAtom);
	const shellNow = () => runningShell(now(), source.mayOperate());
	let isClosed = false;
	let retriedShell: string | null = null;
	/** Typed before the first shell runs, and sent when it does; null from then on. */
	let early: string | null = '';

	const resize = async (cols: number, rows: number) => {
		const shell = shellNow();
		const isRetry = shell !== null && shell === retriedShell;
		retriedShell = null;
		if (shell === null) return;
		const result = await source.resize(cols, rows);
		if (isRetry || isClosed || result._tag !== 'Failure' || isAtomCommandInterrupted(result)) return;
		retriedShell = shell;
		surface.resendSize();
	};

	const send = (data: string, kind?: 'binary' | 'reply') => {
		const session = now();
		const shell = runningShell(session, source.mayOperate());
		if (shell === null) {
			if (early !== null && kind === undefined && source.mayOperate()) early += data;
			return;
		}
		const expected = session.supportsConditionalWrites ? { expectedPid: session.pid! } : {};
		const isSameShell = () => !isClosed && now().lifecycleVersion === session.lifecycleVersion && shellNow() === shell;
		let hasReported = false;
		const report = (note: string) => {
			if (hasReported || isClosed) return;
			hasReported = true;
			writeNote(surface, note);
		};
		const reason = (result: AtomCommandResult<unknown, unknown>, otherwise: string) => (result._tag === 'Failure' && thrownErrorMessage(squashAtomCommandFailure(result))) || otherwise;
		const isGone = (result: AtomCommandResult<unknown, unknown>) => result._tag === 'Failure' && isOtherProcess(squashAtomCommandFailure(result));
		const writer = terminalInputWriter(JSON.stringify([source.environmentId, source.threadId, source.terminalId]));
		void writer(
			data,
			async (chunk, framing, cancelled) => {
				if (!isSameShell() || (framing && session.supportsConditionalWrites && session.pid === null)) return 'not-dispatched';
				const result = await source.write({ data: chunk, ...(kind ? { [kind]: true } : framing), ...(framing ? expected : {}) });
				if (result._tag === 'Success') return true;
				if (isGone(result)) return 'not-dispatched';
				if (isSameShell() && !isAtomCommandInterrupted(result) && !cancelled?.()) report(reason(result, 'Terminal write failed'));
				return false;
			},
			async (isBracketed) => {
				if (kind || session.pid === null) return true;
				if (!isBracketed) {
					await source.write({ data: '', plainWrite: 'abort', ...expected });
					return true;
				}
				if (!source.mayOperate()) return false;
				// Without a process number to compare, only the shell the paste went to may get its end.
				if (!session.supportsConditionalWrites && now().pid !== session.pid) return true;
				const result = await source.write({ data: '\x1b[201~', bracketedPaste: 'abort', ...expected });
				if (result._tag === 'Success' || isGone(result)) return true;
				if (!isAtomCommandInterrupted(result)) report(reason(result, 'Failed to close interrupted paste'));
				return false;
			},
			() => report('Terminal paste interrupted. Paste again when the terminal is ready.'),
		);
	};

	const surface = await GhosttyTerminalSurface.create(mount, {
		theme: terminalTheme(),
		font: { size: DEFAULT_CODE_FONT_SIZE },
		linkFolder: source.folder,
		get visible() {
			return source.isShown();
		},
		host: {
			observeResize(element, onResize) {
				const observer = new ResizeObserver(() => {
					onResize();
					if (element.clientHeight > 0) source.onSized();
				});
				observer.observe(element);
				return () => observer.disconnect();
			},
		},
		onData: (data) => send(data),
		onBinary: (data) => send(data, 'binary'),
		onReply: (data) => send(data, 'reply'),
		onResize: (cols, rows) => void resize(cols, rows),
		onSelectionChange: () => {},
		beforeKey(event) {
			if (terminalCommand(event, true) !== null || isFindKey(event)) {
				event.preventDefault();
				return false;
			}
			const typed = shellKeys(event, surface.isAlternateScreen());
			if (typed === null) return true;
			event.preventDefault();
			event.stopPropagation();
			send(typed);
			return false;
		},
		canActivateLink: isTerminalUrl,
		validateLink: async (text) => isTerminalUrl(text),
		onLinkActivate(text) {
			if (isTerminalUrl(text)) window.open(text, '_blank', 'noopener,noreferrer');
		},
	});

	let cursor = INITIAL_TERMINAL_OUTPUT_CURSOR;
	let shown: TerminalSessionState | undefined;
	let shell: string | null = null;
	let hasEnded = false;

	const follow = (session: TerminalSessionState) => {
		const before = shown;
		// While it attaches again the last screen stays.
		if (before && before.version > 0 && session.version === 0 && session.error === null && session.status !== 'error') return;
		shown = session;
		const nextShell = runningShell(session, source.mayOperate());
		const isNewShell = nextShell !== shell && nextShell !== null;
		shell = nextShell;
		if (isNewShell && before) surface.resendSize();
		surface.setSharedGrid(session.grid);
		const next = writeOutput(surface, session, cursor);
		const wasReset = next.generation !== cursor.generation || next.resetVersion !== cursor.resetVersion;
		cursor = next;
		if (nextShell !== null || session.status === 'error') {
			const typed = early;
			early = null;
			if (typed && nextShell !== null) send(typed);
		}
		if (session.error !== null && (session.error !== before?.error || wasReset)) writeNote(surface, session.error);
		if (session.version > 0 && session.status === 'running') hasEnded = false;
		else if (session.version > 0 && (session.status === 'closed' || session.status === 'exited') && !hasEnded) {
			hasEnded = true;
			writeNote(surface, session.status === 'closed' ? 'Terminal closed' : 'Process exited');
			setTimeout(() => {
				if (hasEnded && !isClosed && source.mayOperate()) source.onEnd();
			}, 0);
		}
	};
	const stop = registry.subscribe(sessionAtom, follow, { immediate: true });

	const themes = new MutationObserver(() => surface.setTheme(terminalTheme()));
	themes.observe(document.documentElement, { attributeFilter: ['class', 'style'] });
	surface.input.readOnly = !source.mayOperate();
	surface.setVisible(source.isShown());

	let query = '';
	let matches: readonly TerminalFindMatch[] = [];
	let at = -1;
	const count = (): FindCount => ({ at: at + 1, total: matches.length });
	const reveal = () => {
		if (at >= 0) surface.revealMatch(matches[at]!, query);
		return count();
	};

	const selection = (): TerminalSelection | null => {
		const place = surface.getSelectionPosition();
		const raw = surface.getSelection();
		const text = raw.replace(/\r\n/g, '\n').replace(/^\n+|\n+$/g, '');
		if (place === null || text === '') return null;
		return { raw, text, ...quotedLines(place.start.y, surface.getSelectionRows()) };
	};

	return {
		setShown: (isShown) => surface.setVisible(isShown),
		setOperable(mayOperate) {
			surface.input.readOnly = !mayOperate;
			if (mayOperate && shell === null) follow(now());
		},
		focus: () => surface.focus(),
		selection,
		async copy() {
			const picked = selection();
			if (picked && !(await copyText(picked.raw))) writeNote(surface, 'Unable to copy terminal selection');
		},
		async paste() {
			if (!source.mayOperate()) return;
			try {
				await surface.pasteFromClipboard(() => navigator.clipboard.readText());
			} catch {
				writeNote(surface, 'Unable to read the clipboard');
			}
		},
		selectAll: () => surface.selectAll(),
		clearSelection: () => surface.clearSelection(),
		toLatest: () => surface.scrollToBottom(),
		find(typed) {
			query = typed;
			const hadMatch = at >= 0;
			matches = surface.findMatches(typed);
			// The newest first: it is the nearest to the prompt.
			at = matches.length - 1;
			if (at < 0 && hadMatch) surface.clearSelection();
			return reveal();
		},
		findNext(isForward) {
			if (query === '') return count();
			// Output since the last step can add or move matches, so look again from the one on screen.
			const current = matches[at];
			matches = surface.findMatches(query);
			const from = current ? matches.findIndex((each) => each.row > current.row || (each.row === current.row && each.index >= current.index)) : -1;
			const isStillThere = from !== -1 && matches[from]!.row === current!.row && matches[from]!.index === current!.index;
			const start = from === -1 ? matches.length : from;
			const next = isForward ? (isStillThere ? start + 1 : start) : start - 1;
			at = matches.length === 0 ? -1 : (next + matches.length) % matches.length;
			return reveal();
		},
		endFind() {
			surface.clearFindCache();
			// A match left selected would turn the next Ctrl+C into a copy.
			if (at >= 0) surface.clearSelection();
			query = '';
			matches = [];
			at = -1;
		},
		close() {
			isClosed = true;
			stop();
			themes.disconnect();
			surface.dispose();
		},
	};
}
