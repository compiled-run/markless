// One file of a <Code> block: its textarea over the highlighted <pre>; edits use execCommand so undo keeps them.
import {
	acceptRow,
	createListbox,
	filterRows,
	isTagName,
	MENU_ASKING,
	MENU_CLOSED,
	MENU_OPEN,
	tagKeyAction,
	transitionMenu,
	type MenuState,
} from './completion-list.ts';
import {
	backspaceText,
	closingPairText,
	enterText,
	indentText,
	offsetOf,
	outdentText,
	type EditAction,
	type EditState,
} from './edit-commands.ts';
import type { Highlighter } from './highlight.ts';
import {
	CARD_ASKING,
	CARD_CLOSED,
	CARD_SHOWN,
	CARD_WAITING,
	cardOf,
	createCard,
	createRenameBox,
	RENAME_APPLYING,
	RENAME_CLOSED,
	RENAME_FINDING,
	RENAME_NAMING,
	transitionRename,
	type RenameState,
	shiftSpans,
	transitionCard,
	type CardState,
} from './info-card.ts';
import { aheadOf, followEdit, holds, snippetKey, typeOver, type Written } from './ahead.ts';
import { problemNote } from './problems.ts';
import type { CodeDiagnostic, CompletionAnswer, InfoAnswer, RenameSite, TypingEdit } from './protocol.ts';

export type CodeEditor = {
	text(): string;
	replace(code: string): void;
	/** Sets the text without focus or an undo step, for code restored from storage. */
	load(code: string): void;
	showProblems(problems: readonly CodeDiagnostic[]): void;
	reveal(line: number, column: number): void;
	/** Focuses the file and selects `start..end`, scrolled into view. */
	select(start: number, end?: number): void;
	/** Replaces `start..end` with `value` as one undo step. */
	edit(start: number, end: number, value: string): void;
	/** The painted text of `start..end`, as a range the page can highlight. */
	rangeOf(start: number, end: number): Range | undefined;
	/** The 0-based row of the painted line under viewport height `y`. */
	rowAt(y: number): number | undefined;
	dispose(): void;
};

export { offsetOf };

/** The text a pane's textarea holds: the file without its final newline, so the two layers have equal lines. */
export function editorText(code: string): string {
	return code.replace(/\n$/, '');
}


/** The first sentence of a diagnostic, as the end of its problem line shows it. */
export function firstSentence(message: string): string {
	const end = message.search(/\.(\s|$)/);
	return end < 0 ? message : message.slice(0, end + 1);
}

/** Where `offset` of `before` lands in `after`: kept before the stretch that changed, moved past it after, and at its start inside. */
function mapOffset(before: string, after: string, offset: number): number {
	let prefix = 0;
	while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix++;
	let suffix = 0;
	while (suffix < before.length - prefix && suffix < after.length - prefix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++;
	if (offset <= prefix) return offset;
	if (offset >= before.length - suffix) return offset + after.length - before.length;
	return prefix;
}

function apply(input: HTMLTextAreaElement, action: EditAction): void {
	if (action.patch) {
		const { value, start, end, mode } = action.patch;
		input.setSelectionRange(start, end);
		// execCommand edits whatever has focus, and a hidden pane's textarea cannot take it.
		const page = input.ownerDocument;
		const native =
			page.activeElement === input &&
			(value || start === end ? page.execCommand('insertText', false, value) : page.execCommand('delete'));
		if (!native) {
			input.setRangeText(value, start, end, 'end');
			input.dispatchEvent(new Event('input', { bubbles: true }));
		}
		const caret = mode === 'start' ? start : start + value.length;
		input.setSelectionRange(mode === 'select' ? start : caret, caret);
	}
	if (action.select)
		input.setSelectionRange(action.select.start, action.select.end, action.select.direction);
}

export function createEditor(
	host: HTMLElement,
	options: {
		readonly file: string;
		readonly highlighter: Highlighter;
		onChange(): void;
		/** What may be typed at `caret`, just after the reader typed the character before it. */
		readonly complete?: (source: string, caret: number) => Promise<CompletionAnswer | TypingEdit | null>;
		/** What the token at `offset` is. */
		readonly info?: (source: string, offset: number) => Promise<InfoAnswer | null>;
		/** Jumps to where the name at `offset` is declared. */
		readonly definition?: (offset: number) => void;
		/** The name a rename at `offset` would start from, or why nothing there can be renamed. */
		readonly renameable?: (offset: number) => Promise<RenameSite>;
		/** Renames the name at `offset` across the block; resolves to why not, or undefined once done. */
		readonly rename?: (offset: number, name: string) => Promise<string | undefined>;
	},
): CodeEditor {
	const input = host.querySelector<HTMLTextAreaElement>('textarea')!;
	const output = host.querySelector<HTMLElement>('pre')!;
	let problems: readonly CodeDiagnostic[] = [];
	// The problems that name a span, moved along as the reader edits until the next build reports.
	let spans: Array<CodeDiagnostic & { readonly start: number; readonly end: number }> = [];
	let spanText = input.value;
	const marks: Range[] = [];
	let lastHtml: string[] = [];
	let leaving = false;
	// Server-rendered lines carry the component's scope class; a line added here needs it too.
	const lineClass = output.firstElementChild?.className ?? 'line';

	// The text the pane's lines show, the server's starter first; a grammar's first use costs WebKit up to a second.
	let paintedText = input.defaultValue;

	function highlight(): void {
		if (input.value === paintedText) return;
		const html = options.highlighter.lines(input.value, options.file);
		const lines = [...output.children] as HTMLElement[];
		for (const [index, markup] of html.entries()) {
			let line = lines[index];
			if (!line) {
				line = document.createElement('span');
				line.className = lineClass;
				output.append(line);
			}
			if (lastHtml[index] !== markup || !line.isConnected) line.innerHTML = markup;
		}
		for (const extra of lines.slice(html.length)) extra.remove();
		lastHtml = html;
		paintedText = input.value;
	}

	function paint(): void {
		highlight();
		const marks = new Map<number, string[]>();
		const errorLines = new Set(problems.filter((problem) => problem.severity !== 'warning').map((problem) => problem.line));
		for (const problem of problems)
			if (problem.line > 0)
				marks.set(problem.line, [
					...(marks.get(problem.line) ?? []),
					firstSentence(problem.message),
				]);
		for (const [index, line] of ([...output.children] as HTMLElement[]).entries()) {
			const mark = marks.get(index + 1);
			line.classList.toggle('problem', mark !== undefined);
			line.classList.toggle('warning', mark !== undefined && !errorLines.has(index + 1));
			if (mark) line.dataset.problem = [...new Set(mark)].join(' ');
			else delete line.dataset.problem;
		}
		markSpans();
		pin();
	}

	// Underlines each problem's span over the highlighted text; the browser draws it, so no markup changes.
	function markSpans(): void {
		const registry = globalThis.CSS?.highlights;
		if (!registry) return;
		let shared = registry.get('code-problem');
		if (!shared) registry.set('code-problem', (shared = new Highlight()));
		let warned = registry.get('code-warning');
		if (!warned) registry.set('code-warning', (warned = new Highlight()));
		for (const range of marks.splice(0)) {
			shared.delete(range);
			warned.delete(range);
		}
		for (const problem of spans) {
			const range = rangeOf(problem.start, problem.end);
			if (!range) continue;
			marks.push(range);
			(problem.severity === 'warning' ? warned : shared).add(range);
		}
	}

	// The textarea never scrolls itself: the pane around both layers does.
	const pin = () => {
		input.scrollTop = 0;
		input.scrollLeft = 0;
	};

	// What the editor wrote for the reader and may still act on: text ahead of the caret to type over, or a block header to Tab out of.
	let written: Written;
	type Step = { readonly before: string; readonly beforeAt: readonly [number, number]; readonly after: string; readonly afterAt: readonly [number, number] };
	const steps: Step[] = [];

	// Every edit the editor makes goes through here, keeping the selections around it for undo and redo.
	function run(action: EditAction): void {
		const before = input.value;
		const beforeAt = [input.selectionStart, input.selectionEnd] as const;
		apply(input, action);
		if (input.value !== before) {
			steps.push({ before, beforeAt, after: input.value, afterAt: [input.selectionStart, input.selectionEnd] });
			if (steps.length > 50) steps.shift();
		}
		if (action.ahead) written = aheadOf(action.ahead, input, written);
		if (action.stop && action.patch) written = { kind: 'snippet', start: action.patch.start, end: action.stop.end, stop: action.stop.at };
	}

	let menu: MenuState = { phase: MENU_CLOSED };
	let listbox: ReturnType<typeof createListbox> | undefined;
	let asks = 0;

	// The text node and offset in it of the character at `offset`, in the highlighted line the textarea sits over.
	function pointIn(offset: number): [Node, number] | Element | undefined {
		const row = input.value.slice(0, offset).split('\n').length - 1;
		const line = output.children[row];
		if (!line) return undefined;
		let column = offset - (input.value.lastIndexOf('\n', offset - 1) + 1);
		const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const length = node.textContent?.length ?? 0;
			if (column < length) return [node, column];
			column -= length;
		}
		return line;
	}

	const rowOf = (offset: number) => input.value.slice(0, offset).split('\n').length - 1;

	// The insert point at `offset` with its whole line's height, so a popup beside it never covers a wrapped line: the left edge of the character there, or at a line's end the right edge of the one before it.
	function lineBox(offset: number): DOMRect | undefined {
		const line = output.children[rowOf(offset)];
		if (!line) return undefined;
		const box = line.getBoundingClientRect();
		const at = pointIn(offset);
		const before = !Array.isArray(at) && offset > 0 && input.value[offset - 1] !== '\n' ? pointIn(offset - 1) : undefined;
		const point = Array.isArray(at) ? at : Array.isArray(before) ? before : undefined;
		if (!point) return new DOMRect(box.left, box.top, 0, box.height);
		const range = document.createRange();
		range.setStart(point[0], point[1]);
		range.setEnd(point[0], point[1] + 1);
		const char = range.getBoundingClientRect();
		return new DOMRect(point === at ? char.left : char.right, box.top, char.width, box.height);
	}

	// The part of the code pane on screen.
	function paneBox(): DOMRect {
		const box = host.getBoundingClientRect();
		const left = Math.max(box.left, 0);
		const top = Math.max(box.top, 0);
		return new DOMRect(left, top, Math.max(Math.min(box.right, innerWidth) - left, 0), Math.max(Math.min(box.bottom, innerHeight) - top, 0));
	}

	// Where a popup for `offset` goes, or undefined once that place is out of the pane on screen.
	function anchorBox(offset: number): DOMRect | undefined {
		const box = lineBox(offset);
		const pane = paneBox();
		if (!box || pane.width === 0 || pane.height === 0) return undefined;
		const y = box.top + Math.min(box.height, 20) / 2;
		return y >= pane.top && y <= pane.bottom && box.left >= pane.left - 1 && box.left <= pane.right + 1 ? box : undefined;
	}

	function rangeOf(start: number, end: number): Range | undefined {
		const from = pointIn(start);
		const to = pointIn(end - 1);
		if (!Array.isArray(from) || !Array.isArray(to)) return undefined;
		const range = document.createRange();
		range.setStart(from[0], from[1]);
		range.setEnd(to[0], to[1] + 1);
		return range;
	}

	// The offset of the character under a viewport point, read from the highlighted lines' boxes.
	function offsetAt(x: number, y: number): number | undefined {
		const lines = [...output.children];
		let lineStart = 0;
		for (const [row, line] of lines.entries()) {
			const length = input.value.indexOf('\n', lineStart) - lineStart;
			const box = line.getBoundingClientRect();
			if (y >= box.top && y < box.bottom) {
				const range = document.createRange();
				const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
				let column = 0;
				for (let node = walker.nextNode(); node; node = walker.nextNode()) {
					for (let index = 0; index < (node.textContent?.length ?? 0); index++, column++) {
						range.setStart(node, index);
						range.setEnd(node, index + 1);
						const char = range.getBoundingClientRect();
						if (x >= char.left && x < char.right && y >= char.top && y < char.bottom) return lineStart + column;
					}
				}
				return undefined;
			}
			lineStart += (row === lines.length - 1 || length < 0 ? input.value.length - lineStart : length) + 1;
		}
		return undefined;
	}

	let card: CardState = { phase: CARD_CLOSED };
	let infoCard: ReturnType<typeof createCard> | undefined;
	let infoAsks = 0;
	const tipDelay = () => {
		const value = getComputedStyle(input).getPropertyValue('--tip-delay').trim();
		return value.endsWith('ms') ? parseFloat(value) : value.endsWith('s') ? parseFloat(value) * 1000 : 600;
	};

	function setCard(next: CardState): void {
		if (card.phase === CARD_WAITING && next !== card) clearTimeout(card.timer);
		card = transitionCard(card, next);
		if (card.phase === CARD_SHOWN) infoCard ??= createCard(input);
		const shown = card.phase === CARD_SHOWN ? card : undefined;
		infoCard?.render(shown?.card, shown && anchorBox(shown.start), shown?.reason === 'problem' ? 'problem' : shown?.reason === 'refused' ? 'sentence' : 'token', paneBox());
	}

	const closeCard = () => {
		if (card.phase !== CARD_CLOSED) setCard({ phase: CARD_CLOSED });
	};

	function askInfo(reason: 'pointer' | 'key', offset: number, retry = reason === 'key'): void {
		if (!options.info || menu.phase !== MENU_CLOSED) return closeCard();
		const id = ++infoAsks;
		const sent = input.value;
		setCard({ phase: CARD_ASKING, reason, offset, ask: id });
		void options.info(sent, offset).then((info) => {
			if (card.phase !== CARD_ASKING || card.ask !== id) return;
			if (input.value !== sent) return closeCard();
			// The caret just after a name asks about that name, as an editor does.
			if (!info && retry && offset > 0) return askInfo(reason, offset - 1, false);
			if (!info) {
				closeCard();
				// Nothing to say about the token, so the problem the caret sits in shows again.
				return cardAtCaret();
			}
			setCard({ phase: CARD_SHOWN, reason, start: info.start, end: info.end, card: cardOf(info) });
		});
	}

	// The problem the caret sits in shows its message, unless the list or an asked-for card is up.
	function cardAtCaret(): void {
		if (menu.phase !== MENU_CLOSED) return;
		if (card.phase !== CARD_CLOSED && !(card.phase === CARD_SHOWN && card.reason === 'problem')) return;
		const caret = input.selectionEnd;
		const problem =
			document.activeElement === input && input.selectionStart === caret
				? spans
						.filter((entry) => entry.start <= caret && caret <= entry.end)
						.sort((left, right) => left.end - left.start - (right.end - right.start))[0]
				: undefined;
		if (!problem) return closeCard();
		const { start, end } = problem;
		if (card.phase === CARD_SHOWN && card.start === start && card.end === end) return;
		setCard({ phase: CARD_SHOWN, reason: 'problem', start, end, card: { title: problemNote({ first: problem, places: [problem] }).message, kind: '', body: '' } });
	}

	const onPointerMove = (event: PointerEvent) => {
		if (event.pointerType === 'touch' || event.buttons !== 0 || !options.info) return;
		const offset = offsetAt(event.clientX, event.clientY);
		if (card.phase === CARD_SHOWN && card.reason !== 'problem' && offset !== undefined && card.start <= offset && offset < card.end) return;
		if ((card.phase === CARD_WAITING || card.phase === CARD_ASKING) && card.offset === offset) return;
		if (offset === undefined) {
			if (card.phase === CARD_WAITING || (card.phase !== CARD_CLOSED && 'reason' in card && card.reason === 'pointer')) closeCard();
			return;
		}
		const timer = setTimeout(() => {
			if (card.phase === CARD_WAITING && card.offset === offset) askInfo('pointer', offset);
		}, tipDelay());
		setCard({ phase: CARD_WAITING, offset, timer });
	};

	let renaming: RenameState = { phase: RENAME_CLOSED };
	let renameBox: ReturnType<typeof createRenameBox> | undefined;

	function setRename(next: RenameState): void {
		renaming = transitionRename(renaming, next);
		if (renaming.phase === RENAME_NAMING) renameBox ??= createRenameBox(input, { submit, cancel: cancelRename });
		renameBox?.render(renaming, 'start' in renaming ? anchorBox(renaming.start) : undefined, paneBox());
	}

	// Escape hands the code its focus and caret back; leaving the box for somewhere else leaves both where the reader put them.
	function cancelRename(why: 'escape' | 'blur' | 'hidden'): void {
		if (renaming.phase === RENAME_CLOSED) return;
		const caret = 'caret' in renaming ? renaming.caret : undefined;
		const held = renameBox?.holdsFocus() ?? false;
		setRename({ phase: RENAME_CLOSED });
		if (why === 'blur' || !held) return;
		input.focus({ preventScroll: true });
		if (why === 'escape' && caret !== undefined) input.setSelectionRange(caret, caret);
	}

	function startRename(): void {
		if (!options.rename || !options.renameable || renaming.phase !== RENAME_CLOSED) return;
		const id = ++infoAsks;
		const caret = input.selectionEnd;
		const sent = input.value;
		setRename({ phase: RENAME_FINDING, ask: id });
		const found = (site: RenameSite, retry: boolean): void => {
			if (renaming.phase !== RENAME_FINDING || renaming.ask !== id) return;
			// The caret just after a name renames that name.
			if ('refused' in site && retry && caret > 0) return void options.renameable!(caret - 1).then((next) => found(next, false));
			if ('refused' in site || input.value !== sent || document.activeElement !== input) {
				setRename({ phase: RENAME_CLOSED });
				// Something that cannot be renamed opens no box, so the keys that follow cannot be taken for a new name; the card says why.
				if ('refused' in site && input.value === sent && document.activeElement === input)
					setCard({ phase: CARD_SHOWN, reason: 'refused', start: caret, end: caret, card: { title: site.refused, kind: '', body: '' } });
				return;
			}
			setRename({ phase: RENAME_NAMING, start: site.start, end: site.end, name: site.name, caret });
		};
		void options.renameable(caret).then((site) => found(site, true));
	}

	function submit(name: string): void {
		if (renaming.phase !== RENAME_NAMING) return;
		const { start, end, caret } = renaming;
		setRename({ ...renaming, phase: RENAME_APPLYING });
		void options.rename!(start, name.trim()).then((refused) => {
			if (renaming.phase !== RENAME_APPLYING) return;
			if (refused) setRename({ phase: RENAME_NAMING, start, end, name, caret, message: refused });
			else setRename({ phase: RENAME_CLOSED });
		});
	}

	const onPointerLeave = () => {
		if (card.phase === CARD_WAITING || ('reason' in card && card.reason === 'pointer')) closeCard();
	};

	function setMenu(next: MenuState): void {
		menu = transitionMenu(menu, next);
		if (menu.phase === MENU_OPEN) closeCard();
		if (menu.phase === MENU_OPEN) listbox ??= createListbox(input, pick);
		listbox?.render(menu, menu.phase === MENU_OPEN ? anchorBox(menu.anchor) : undefined, paneBox());
	}

	const closeMenu = () => {
		if (menu.phase !== MENU_CLOSED) setMenu({ phase: MENU_CLOSED });
	};

	/** Opens or refilters the list on what the reader typed from `answer.anchor`, or closes it once nothing matches. */
	function show(answer: CompletionAnswer): void {
		const caret = input.selectionEnd;
		const query = input.value.slice(answer.anchor, caret);
		// The block list's word starts with its `@`, so deleting the `@` closes it, as deleting the `<` closes the tag list.
		const valid = input.selectionStart === caret && caret >= answer.anchor + (answer.want === 'blocks' ? 1 : 0) && !query.includes('\n');
		const shown = valid ? filterRows(answer.rows, query, answer.want) : [];
		// A tag name no row has, such as a custom element, keeps the list open without rows for its space or `>`.
		if (shown.length === 0 && !(valid && answer.want === 'tags' && isTagName(query))) return closeMenu();
		const { want, anchor, rows, fromLastGood, note } = answer;
		setMenu({ phase: MENU_OPEN, want, anchor, rows, shown, active: 0, fromLastGood, ...(note ? { note } : {}) });
	}

	function ask(): void {
		const id = ++asks;
		const caret = input.selectionEnd;
		const sent = input.value;
		setMenu({ phase: MENU_ASKING, caret, ask: id });
		void options.complete!(sent, caret).then((answer) => {
			if (menu.phase !== MENU_ASKING || menu.ask !== id) return;
			// A key typed while this one was asked about was never asked about itself; a deletion asks nothing.
			const latest = menu.deleted ?? false;
			const again = () => {
				if (!latest && input.value !== sent && input.selectionStart === input.selectionEnd) ask();
			};
			// An answer is for the exact text and caret it was asked about; any later key drops it.
			if (answer?.want === 'edit') {
				closeMenu();
				const still = input.value === sent && input.selectionStart === caret && input.selectionEnd === caret;
				if (still) run({ patch: { value: answer.value, start: answer.start, end: answer.end, mode: 'start' }, select: { start: caret, end: caret }, ahead: answer.value });
				else again();
				return;
			}
			// Only a word the typed character starts opens the list; one the reader is in the middle of does not.
			if (!answer || answer.anchor < caret - 1 || input.value.slice(0, answer.anchor) !== sent.slice(0, answer.anchor)) {
				closeMenu();
				again();
				return;
			}
			show(answer);
		});
	}

	function pick(index: number): void {
		if (menu.phase !== MENU_OPEN) return;
		const row = menu.shown[index];
		const { anchor, want } = menu;
		if (want === 'reason') return;
		closeMenu();
		if (!row) return;
		const caret = input.selectionEnd;
		run(acceptRow(input.value, anchor, caret, want, row));
	}

	// A typed key, a closing pair it added, or an accepted row; the worker reads the character before the caret.
	const typedOne = (event: Event) => {
		const typed = event as InputEvent;
		return typed.inputType === 'insertText' && !!typed.data;
	};

	const onInput = (event: Event) => {
		const before = spanText;
		spans = shiftSpans(spans, spanText, input.value);
		spanText = input.value;
		const kind = (event as InputEvent).inputType;
		if (kind === 'historyUndo' || kind === 'historyRedo') {
			written = undefined;
			// Undo or redo of the editor's own edit lands the selection where the reader had it, not across the edit's text.
			const step = [...steps].reverse().find((entry) => (kind === 'historyUndo' ? entry.before : entry.after) === input.value);
			const at = step && (kind === 'historyUndo' ? step.beforeAt : step.afterAt);
			if (at) input.setSelectionRange(at[0], at[1]);
		} else written = followEdit(written, before, input);
		if (card.phase !== CARD_CLOSED) closeCard();
		paint();
		options.onChange();
		const typed = typedOne(event);
		// After the key's whole edit, so a closing pair has put the caret back between the quotes.
		queueMicrotask(() => {
			if (menu.phase === MENU_OPEN) show(menu);
			else if (menu.phase === MENU_ASKING && input.selectionEnd < menu.caret - 1) closeMenu();
			else if (menu.phase === MENU_ASKING) setMenu({ ...menu, deleted: !typed });
			// A character the open list could not take may start something new, like the space after a tag name.
			const fine = !!options.complete && matchMedia('(pointer: fine)').matches;
			if (menu.phase === MENU_CLOSED && fine && typed) ask();
			cardAtCaret();
		});
	};

	// Keys the open list takes; any other caret move closes it and keeps its usual meaning.
	function menuKey(event: KeyboardEvent): boolean {
		if (menu.phase === MENU_OPEN && menu.want === 'tags' && input.selectionStart === input.selectionEnd) {
			const action = tagKeyAction(input.value, menu.anchor, input.selectionEnd, event.key, menu.rows, menu.shown[menu.active]);
			if (action) {
				closeMenu();
				run(action);
				return true;
			}
		}
		// A list without rows shows nothing, so the keys it would take keep their usual meaning.
		if (menu.phase === MENU_OPEN && !event.shiftKey && menu.shown.length > 0) {
			const count = menu.shown.length;
			if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
				const step = event.key === 'ArrowDown' ? 1 : -1;
				setMenu({ ...menu, active: (menu.active + step + count) % count });
				return true;
			}
			if ((event.key === 'Enter' || event.key === 'Tab') && menu.want === 'reason') closeMenu();
			else if (event.key === 'Enter' || event.key === 'Tab') {
				pick(menu.active);
				return true;
			}
			if (event.key === 'Escape') {
				closeMenu();
				return true;
			}
		}
		if (event.key.length > 1 && !['Backspace', 'Shift', 'CapsLock'].includes(event.key)) closeMenu();
		return false;
	}

	const onKeydown = (event: KeyboardEvent) => {
		const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
		if ((event.key === 'F1' || event.key === 'F2') && plain) {
			event.preventDefault();
			closeMenu();
			closeCard();
			if (event.key === 'F1') askInfo('key', input.selectionEnd);
			else startRename();
			return;
		}
		if (event.key.toLowerCase() === 'b' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && options.definition) {
			event.preventDefault();
			closeMenu();
			closeCard();
			options.definition(input.selectionEnd);
			return;
		}
		// Escape closes the card and still counts toward Escape then Tab, so a problem card never traps focus; the page does not take it too.
		if (event.key === 'Escape' && card.phase !== CARD_CLOSED) {
			closeCard();
			event.preventDefault();
		} else if (card.phase !== CARD_CLOSED && !(card.phase === CARD_SHOWN && card.reason === 'problem')) closeCard();
		if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
		if (menu.phase !== MENU_CLOSED && menuKey(event)) {
			event.preventDefault();
			event.stopPropagation();
			leaving = false;
			return;
		}
		if (event.key === 'Escape') {
			leaving = true;
			return;
		}
		if (event.key === 'Tab' && leaving) return;
		leaving = false;
		const over = written?.kind === 'ahead' && event.key.length === 1 ? typeOver(input, written, event.key) : undefined;
		if (over) {
			event.preventDefault();
			closeMenu();
			written = undefined;
			run(over.action);
			written = over.ahead;
			return;
		}
		const next = !event.shiftKey ? snippetKey(input, written, event.key) : undefined;
		if (next) {
			event.preventDefault();
			written = undefined;
			run(next);
			return;
		}
		const state: EditState = input;
		let action: EditAction = {};
		if (event.key === 'Tab') action = event.shiftKey ? outdentText(state) : indentText(state);
		else if (event.key === 'Enter' && !event.shiftKey) action = enterText(state);
		else if (event.key === 'Backspace') {
			action = closingPairText(state, 'Backspace');
			if (!action.select) action = backspaceText(state);
		} else if (event.key.length === 1) action = closingPairText(state, event.key);
		// Backspace only widens the selection; the browser's own delete removes it.
		if (event.key === 'Tab' || (event.key !== 'Backspace' && (action.patch || action.select)))
			event.preventDefault();
		run(action);
	};

	// Keep the caret's line in view inside the pane, which scrolls instead of the textarea.
	const onSelect = () => {
		if (!holds(written, input)) written = undefined;
		if (document.activeElement !== input) return;
		const row = input.value.slice(0, input.selectionEnd).split('\n').length - 1;
		const line = output.children[row] as HTMLElement | undefined;
		line?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		cardAtCaret();
	};

	// Coming back in starts over: an Escape pressed before leaving does not make the next Tab leave too.
	const onFocus = () => {
		leaving = false;
	};

	// Popups follow their place while it stays in the pane on screen, and close once it leaves; a pointer's card closes on any scroll, as its word moves away from the pointer.
	const reposition = (event?: Event) => {
		const scrolled = event?.type === 'scroll';
		if (menu.phase === MENU_OPEN) {
			if (anchorBox(menu.anchor)) setMenu(menu);
			else closeMenu();
		}
		if (card.phase === CARD_WAITING && scrolled) closeCard();
		if (card.phase === CARD_SHOWN) {
			if ((scrolled && card.reason === 'pointer') || !anchorBox(card.start)) closeCard();
			else setCard(card);
		}
		if (renaming.phase === RENAME_NAMING || renaming.phase === RENAME_APPLYING) {
			const token = anchorBox(renaming.start);
			if (token) renameBox?.render(renaming, token, paneBox());
			else cancelRename('hidden');
		}
	};
	let resizing = 0;
	// Placed on the next frame, so moving a popup never runs inside the resize notification.
	const resized = new ResizeObserver(() => {
		cancelAnimationFrame(resizing);
		resizing = requestAnimationFrame(() => reposition());
	});

	const onBlur = () => {
		closeMenu();
		closeCard();
		written = undefined;
	};

	const onPointerDown = (event: PointerEvent) => {
		closeMenu();
		closeCard();
		if (!(event.ctrlKey || event.metaKey) || !options.definition) return;
		const offset = offsetAt(event.clientX, event.clientY);
		if (offset === undefined) return;
		event.preventDefault();
		options.definition(offset);
	};

	input.addEventListener('input', onInput);
	input.addEventListener('keydown', onKeydown);
	input.addEventListener('keyup', onSelect);
	input.addEventListener('scroll', pin);
	input.addEventListener('blur', onBlur);
	input.addEventListener('focus', onFocus);
	input.addEventListener('pointerdown', onPointerDown);
	input.addEventListener('pointerup', onSelect);
	input.addEventListener('pointermove', onPointerMove);
	input.addEventListener('pointerleave', onPointerLeave);
	document.addEventListener('scroll', reposition, { capture: true, passive: true });
	document.addEventListener('fullscreenchange', reposition);
	window.addEventListener('resize', reposition);
	resized.observe(host);
	input.readOnly = false;
	lastHtml = [...output.children].map((line) => line.innerHTML);

	return {
		text: () => `${input.value}\n`,
		replace(code) {
			input.focus({ preventScroll: true });
			apply(input, {
				patch: {
					value: editorText(code),
					start: 0,
					end: input.value.length,
					mode: 'start',
				},
			});
		},
		load(code) {
			// A click that booted the block has put the caret in the starter; it keeps its place in the code loaded over it.
			const old = input.value;
			const next = editorText(code);
			const [start, end] = [mapOffset(old, next, input.selectionStart), mapOffset(old, next, input.selectionEnd)];
			input.value = next;
			if (input.ownerDocument.activeElement === input) input.setSelectionRange(start, end);
			spans = [];
			spanText = input.value;
			paint();
		},
		showProblems(next) {
			problems = next;
			spans = next.filter((problem): problem is (typeof spans)[number] => problem.start !== undefined && problem.end !== undefined);
			spanText = input.value;
			paint();
			cardAtCaret();
		},
		reveal(line, column) {
			const at = offsetOf(input.value, line, column);
			input.focus({ preventScroll: true });
			input.setSelectionRange(at, at);
			(output.children[Math.max(line - 1, 0)] as HTMLElement | undefined)?.scrollIntoView({
				block: 'nearest',
			});
		},
		select(start, end = start) {
			input.focus({ preventScroll: true });
			input.setSelectionRange(start, end);
			(output.children[rowOf(start)] as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest' });
		},
		edit(start, end, value) {
			// The browser scrolls to the end of an edit; the reader's view stays where it was.
			const pane = host.scrollTop;
			const page = [scrollX, scrollY] as const;
			input.focus({ preventScroll: true });
			run({ patch: { value, start, end, mode: 'end' } });
			host.scrollTop = pane;
			if (scrollX !== page[0] || scrollY !== page[1]) scrollTo(page[0], page[1]);
		},
		rangeOf,
		rowAt(y) {
			const row = [...output.children].findIndex((line) => {
				const box = line.getBoundingClientRect();
				return y >= box.top && y < box.bottom;
			});
			return row < 0 ? undefined : row;
		},
		dispose() {
			input.removeEventListener('input', onInput);
			input.removeEventListener('keydown', onKeydown);
			input.removeEventListener('keyup', onSelect);
			input.removeEventListener('scroll', pin);
			input.removeEventListener('blur', onBlur);
			input.removeEventListener('focus', onFocus);
			input.removeEventListener('pointerdown', onPointerDown);
			input.removeEventListener('pointerup', onSelect);
			input.removeEventListener('pointermove', onPointerMove);
			input.removeEventListener('pointerleave', onPointerLeave);
			document.removeEventListener('scroll', reposition, { capture: true });
			document.removeEventListener('fullscreenchange', reposition);
			window.removeEventListener('resize', reposition);
			resized.disconnect();
			cancelAnimationFrame(resizing);
			closeMenu();
			closeCard();
			listbox?.dispose();
			infoCard?.dispose();
			cancelRename('blur');
			renameBox?.dispose();
			spans = [];
			markSpans();
			input.readOnly = true;
		},
	};
}
