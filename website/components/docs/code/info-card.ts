// The Code editor's info card: what the token under the pointer or caret is, or the problem the caret sits in.
import type { InfoAnswer } from './protocol.ts';

export const CARD_CLOSED = 0;
export const CARD_WAITING = 1;
export const CARD_ASKING = 2;
export const CARD_SHOWN = 3;

export type CardContent = { readonly title: string; readonly kind: string; readonly body: string };
type Asked = 'pointer' | 'key';

/** One state for the card: closed, a pointer resting before it asks, asking the worker, or shown over `start..end`. */
export type CardState =
	| { readonly phase: typeof CARD_CLOSED }
	| { readonly phase: typeof CARD_WAITING; readonly offset: number; readonly timer: ReturnType<typeof setTimeout> | 0 }
	| { readonly phase: typeof CARD_ASKING; readonly reason: Asked; readonly offset: number; readonly ask: number }
	| {
			readonly phase: typeof CARD_SHOWN;
			/** `problem`: the build problem the caret sits in; `refused`: why the key the reader pressed does nothing here. */
		readonly reason: Asked | 'problem' | 'refused';
			readonly start: number;
			readonly end: number;
			readonly card: CardContent;
	  };

/** The one way the card changes state; a move its lifecycle does not allow throws. */
export function transitionCard(from: CardState, to: CardState): CardState {
	const problemFree = from.phase === CARD_CLOSED || (from.phase === CARD_SHOWN && from.reason === 'problem');
	const allowed =
		to.phase === CARD_CLOSED ||
		to.phase === CARD_WAITING ||
		(to.phase === CARD_ASKING && (to.reason === 'key' || from.phase === CARD_WAITING)) ||
		(to.phase === CARD_SHOWN &&
			(to.reason === 'problem' || to.reason === 'refused'
				? problemFree
				: (from.phase === CARD_ASKING && from.reason === to.reason) ||
					(from.phase === CARD_SHOWN && from.reason === to.reason && from.start === to.start && from.end === to.end)));
	if (!allowed) throw new Error(`The info card cannot move from phase ${from.phase} to ${to.phase}.`);
	return to;
}

/** What the card says for a token: its sentence, or for a name where it comes from and where it is declared. */
export function cardOf(info: InfoAnswer): CardContent {
	const notes = [
		info.doc,
		info.from ? `Imported from \`${info.from}\`.` : '',
		info.declared ? `Declared in \`${info.declared.file}\`, line ${info.declared.line}.` : '',
	];
	return { title: info.token, kind: info.kind, body: notes.filter(Boolean).join(' ') };
}

/** `spans` after the reader's edit turned `before` into `after`: moved past the edit, or dropped when it touched them. */
export function shiftSpans<T extends { readonly start: number; readonly end: number }>(
	spans: readonly T[],
	before: string,
	after: string,
): T[] {
	let prefix = 0;
	while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix++;
	let suffix = 0;
	while (
		suffix < before.length - prefix &&
		suffix < after.length - prefix &&
		before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
	)
		suffix++;
	const changedEnd = before.length - suffix;
	const delta = after.length - before.length;
	const kept: T[] = [];
	for (const span of spans) {
		if (span.end <= prefix) kept.push(span);
		else if (span.start >= changedEnd) kept.push({ ...span, start: span.start + delta, end: span.end + delta });
	}
	return kept;
}

/** Puts a popup beside `token` on the side it prefers when that side has room inside `pane`, else on the other side, clamped inside the pane. */
function place(popup: HTMLElement, token: DOMRect, pane: DOMRect | undefined, prefer: 'above' | 'below'): void {
	const gap = 6;
	const top = Math.max(pane?.top ?? 0, 0);
	const bottom = Math.min(pane?.bottom ?? innerHeight, innerHeight);
	const left = Math.max(pane?.left ?? 0, 0) + 4;
	const right = Math.min(pane?.right ?? innerWidth, innerWidth) - 4;
	const height = popup.offsetHeight;
	const above = token.top - height - gap;
	const below = token.bottom + gap;
	const fitsAbove = above >= top;
	const fitsBelow = below + height <= bottom;
	const up = prefer === 'above' ? fitsAbove || !fitsBelow : !fitsBelow && fitsAbove;
	popup.style.top = `${Math.max(top, Math.min(up ? above : below, bottom - height))}px`;
	popup.style.left = `${Math.max(left, Math.min(token.left, right - popup.offsetWidth))}px`;
}

/** A sentence as nodes: its backticked names in the code face, as the static tips draw them. */
function sentence(text: string, scope: readonly string[]): Node[] {
	return text.split('`').map((piece, index) => {
		if (index % 2 === 0) return document.createTextNode(piece);
		const code = document.createElement('span');
		code.classList.add('tsrx-tip-code', ...scope);
		code.textContent = piece;
		return code;
	});
}

/** The card element for one editor, in the static code blocks' tip markup; it carries the editor's scope class. */
export function createCard(input: HTMLTextAreaElement) {
	const scope = [...input.classList].filter((name) => name !== 'input');
	const card = document.createElement('div');
	card.classList.add('info', ...scope);
	card.id = `${input.id || 'code'}-info-${Math.random().toString(36).slice(2, 8)}`;
	card.setAttribute('role', 'tooltip');
	card.popover = 'manual';
	card.addEventListener('pointerdown', (event) => event.preventDefault());
	input.parentElement!.append(card);

	/** Shows `content` beside `token`, above it when there is room in `pane`, below it otherwise, and never outside it; a sentence card's title is a sentence, not a token. */
	function render(content: CardContent | undefined, token: DOMRect | undefined, look: 'token' | 'problem' | 'sentence', pane?: DOMRect): void {
		if (!content || !token) {
			if (card.matches(':popover-open')) card.hidePopover();
			input.removeAttribute('aria-describedby');
			return;
		}
		const title = document.createElement('span');
		title.classList.add('tsrx-tip-title', ...scope);
		title.append(...sentence(look !== 'token' ? content.title : `\`${content.title}\`${content.kind ? ` · ${content.kind}` : ''}`, scope));
		const body = document.createElement('span');
		body.classList.add('tsrx-tip-body', ...scope);
		body.append(...sentence(content.body, scope));
		card.replaceChildren(title, ...(content.body ? [body] : []));
		card.toggleAttribute('data-problem', look === 'problem');
		if (!card.matches(':popover-open')) card.showPopover();
		place(card, token, pane, 'above');
		input.setAttribute('aria-describedby', card.id);
	}

	return {
		render,
		dispose() {
			render(undefined, undefined, 'token');
			card.remove();
		},
	};
}

export const RENAME_CLOSED = 0;
export const RENAME_FINDING = 1;
export const RENAME_NAMING = 2;
export const RENAME_APPLYING = 3;

/** One state for a rename: finding the name at the caret, the reader typing its new name, or the edits being applied; `caret` is where F2 was pressed. */
export type RenameState =
	| { readonly phase: typeof RENAME_CLOSED }
	| { readonly phase: typeof RENAME_FINDING; readonly ask: number }
	| {
			readonly phase: typeof RENAME_NAMING;
			readonly start: number;
			readonly end: number;
			readonly name: string;
			readonly caret: number;
			readonly message?: string;
	  }
	| { readonly phase: typeof RENAME_APPLYING; readonly start: number; readonly end: number; readonly name: string; readonly caret: number };

/** The one way a rename changes state; a move its lifecycle does not allow throws. */
export function transitionRename(from: RenameState, to: RenameState): RenameState {
	const allowed =
		to.phase === RENAME_CLOSED ||
		(to.phase === RENAME_FINDING && from.phase === RENAME_CLOSED) ||
		(to.phase === RENAME_NAMING && (from.phase === RENAME_FINDING || from.phase === RENAME_APPLYING)) ||
		(to.phase === RENAME_APPLYING && from.phase === RENAME_NAMING);
	if (!allowed) throw new Error(`A rename cannot move from phase ${from.phase} to ${to.phase}.`);
	return to;
}

/** The new-name box for one editor: Enter renames, Escape or leaving the box cancels. */
export function createRenameBox(input: HTMLTextAreaElement, on: { submit(name: string): void; cancel(why: 'escape' | 'blur'): void }) {
	const scope = [...input.classList].filter((name) => name !== 'input');
	const box = document.createElement('div');
	box.classList.add('info', 'rename', ...scope);
	box.popover = 'manual';
	const field = document.createElement('input');
	field.classList.add('name', ...scope);
	field.spellcheck = false;
	field.autocapitalize = 'off';
	field.setAttribute('aria-label', 'New name. Enter renames it everywhere in this block; Escape cancels.');
	const note = document.createElement('span');
	note.classList.add('tsrx-tip-body', ...scope);
	note.setAttribute('role', 'status');
	box.append(field, note);
	input.parentElement!.append(box);
	field.addEventListener('keydown', (event) => {
		if (event.key === 'Enter') on.submit(field.value);
		else if (event.key === 'Escape') on.cancel('escape');
		else return;
		event.preventDefault();
		event.stopPropagation();
	});
	field.addEventListener('blur', () => {
		if (box.matches(':popover-open')) on.cancel('blur');
	});

	function render(state: RenameState, token: DOMRect | undefined, pane?: DOMRect): void {
		if (state.phase !== RENAME_NAMING && state.phase !== RENAME_APPLYING) {
			if (box.matches(':popover-open')) box.hidePopover();
			return;
		}
		const opening = !box.matches(':popover-open');
		if (opening) {
			box.showPopover();
			field.value = state.name;
		}
		field.readOnly = state.phase === RENAME_APPLYING;
		note.replaceChildren(...sentence(state.phase === RENAME_NAMING ? (state.message ?? '') : '', scope));
		if (token) place(box, token, pane, 'below');
		if (opening) {
			field.focus();
			field.select();
		}
	}

	return {
		render,
		holdsFocus: () => box.contains(document.activeElement),
		dispose() {
			box.remove();
		},
	};
}
