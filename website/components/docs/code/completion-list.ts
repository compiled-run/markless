// The completion list of a Code editor: its lifecycle, its rows and what each row inserts.
import type { EditAction } from './edit-commands.ts';
import type { CompletionRow, CompletionWant } from './protocol.ts';

export const MENU_CLOSED = 0;
export const MENU_ASKING = 1;
export const MENU_OPEN = 2;

/** One state for the list: closed, waiting on the worker after a key at `caret` (a deletion opens no rows), or open on its rows. */
export type MenuState =
	| { readonly phase: typeof MENU_CLOSED }
	| { readonly phase: typeof MENU_ASKING; readonly caret: number; readonly ask: number; readonly deleted?: boolean }
	| {
			readonly phase: typeof MENU_OPEN;
			readonly want: CompletionWant;
			readonly anchor: number;
			readonly rows: readonly CompletionRow[];
			readonly shown: readonly CompletionRow[];
			readonly active: number;
			readonly fromLastGood: boolean;
			/** Why the rows will not build where they would go, shown under them. */
			readonly note?: string;
	  };

/** The one way the list changes state; a move its lifecycle does not allow throws. */
export function transitionMenu(from: MenuState, to: MenuState): MenuState {
	const allowed =
		to.phase === MENU_CLOSED ||
		to.phase === MENU_ASKING ||
		(to.phase === MENU_OPEN &&
			(from.phase === MENU_ASKING ||
				(from.phase === MENU_OPEN && from.anchor === to.anchor && from.want === to.want)));
	if (!allowed) throw new Error(`The completion list cannot move from phase ${from.phase} to ${to.phase}.`);
	return to;
}

// Lists where a word typed in full closes the list, so Enter after it stays a new line.
const CLOSES_ON_EXACT: ReadonlySet<CompletionWant> = new Set(['names', 'attributes', 'classes', 'exports']);

/** The rows that start with what the reader typed from the anchor. */
export function filterRows(rows: readonly CompletionRow[], query: string, want: CompletionWant): CompletionRow[] {
	// A reason shows until the next key.
	if (want === 'reason') return query ? [] : [...rows];
	if (CLOSES_ON_EXACT.has(want) && rows.some((row) => row.label === query)) return [];
	// `<>` typed by hand is a whole fragment tag, so the list has nothing more to offer for it.
	if (want === 'tags' && query === '>') return [];
	const lower = query.toLowerCase();
	// A closing tag row shows only once the reader has typed `</`.
	const closing = want === 'tags' && lower.startsWith('/');
	return rows.filter((row) => row.label.toLowerCase().startsWith(lower) && (want !== 'tags' || row.label.startsWith('/') === closing));
}

const LABELS: Readonly<Record<string, string>> = { '@{': '@{ }', '>': '<>', '/>': '</>' };
export const labelOf = (row: CompletionRow) => LABELS[row.label] ?? row.label;

// `|` marks the caret and `« »` a placeholder left selected, so typing replaces it and the block builds meanwhile; with both, `|` is where Tab goes next.
const SNIPPETS: Readonly<Record<string, string>> = {
	'@if': '@if («true») {\n>|\n}',
	'@else if': '@else if («false») {\n>|\n}',
	'@else': '@else {\n>|\n}',
	'@for': '@for (const item of «[]»; key item) {\n>|\n}',
	'@empty': '@empty {\n>|\n}',
	'@switch': "@switch («''») {\n>@default: {\n>>|\n>}\n}",
	'@case': "@case «''»: {\n>|\n}",
	'@default': '@default: {\n>|\n}',
	'@try': '@try {\n>|\n} @pending {\n>\n}',
	'@pending': '@pending {\n>|\n}',
	'@catch': '@catch (error) {\n>|\n}',
	'@{': '@{\n>|\n}',
};

/** Whether accepting a block row selects a header value first, with its body as the next stop. */
export const hasHeader = (label: string) => SNIPPETS[label]?.includes('«') ?? false;

/**
 * Replaces `anchor..caret` with `template`: each `\n` line takes the anchor line's indent and one
 * more level per leading `>`, `|` places the caret and `« »` selects a placeholder, `|` then being the next stop.
 */
export function insertTemplate(value: string, anchor: number, caret: number, template: string, ownLine = false): EditAction {
	let lineStart = anchor;
	while (lineStart > 0 && value[lineStart - 1] !== '\n') lineStart--;
	let indentEnd = lineStart;
	while (value[indentEnd] === '\t' || value[indentEnd] === ' ') indentEnd++;
	const indent = value.slice(lineStart, Math.min(indentEnd, anchor));
	let lineEnd = caret;
	while (lineEnd < value.length && value[lineEnd] !== '\n') lineEnd++;
	// Code after the caret on its line goes on a line of its own below the template, keeping its indent.
	const after = ownLine && value.slice(caret, lineEnd).trim() !== '' ? `\n${value[caret] === '\t' || value[caret] === ' ' ? '' : indent}` : '';
	let text = template
		.split('\n')
		.map((line, index) => {
			if (index === 0) return line;
			const depth = /^>*/.exec(line)![0].length;
			return indent + '\t'.repeat(depth) + line.slice(depth);
		})
		.join('\n');
	let select: [number, number];
	let stop: EditAction['stop'];
	const open = text.indexOf('«');
	if (open >= 0) {
		const close = text.indexOf('»', open);
		select = [open, close - 1];
		text = text.slice(0, open) + text.slice(open + 1, close) + text.slice(close + 1);
		const next = text.indexOf('|');
		if (next >= 0) {
			text = text.replace('|', '');
			stop = { end: anchor + text.indexOf('{', close - 1), at: anchor + next };
		}
	} else {
		const at = text.indexOf('|');
		select = at >= 0 ? [at, at] : [text.length, text.length];
		text = text.replace('|', '');
	}
	text += after;
	return {
		patch: { value: text, start: anchor, end: caret, mode: 'end' },
		select: { start: anchor + select[0], end: anchor + select[1] },
		...(stop ? { stop } : {}),
	};
}

const TAG_NAME = /^[A-Za-z][\w.:-]*$/;
/** Whether what the reader typed after `<` can still be a tag name, so the tag list stays open without rows. */
export const isTagName = (typed: string) => TAG_NAME.test(typed);

/** A tag template's text after its caret mark: what the editor writes ahead of the reader, which typing may step over. */
const tailOf = (template: string) => (template.includes('|') ? template.slice(template.indexOf('|') + 1) : '');

/**
 * What a space, `>` or `/` writes after a tag name typed with the tag list open; undefined leaves the key alone.
 * A space after part of a name takes the `active` row it highlights.
 */
export function tagKeyAction(
	value: string,
	anchor: number,
	caret: number,
	key: string,
	rows: readonly CompletionRow[],
	active?: CompletionRow,
): EditAction | undefined {
	const typed = value.slice(anchor, caret);
	const exact = rows.find((entry) => entry.label === typed);
	if (typed.startsWith('/')) return key === '>' && exact ? insertTemplate(value, anchor, caret, exact.insert ?? exact.label) : undefined;
	if (!isTagName(typed)) return undefined;
	const row = exact ?? (key === ' ' && active && isTagName(active.label) && active.label.toLowerCase().startsWith(typed.toLowerCase()) ? active : undefined);
	const name = row?.label ?? typed;
	const closes = row?.closes;
	const template =
		key === '/'
			? `${name} />|`
			: key === ' '
				? closes ? `${name} | />` : `${name} |></${name}>`
				: key === '>'
					? closes === 'void' ? `${name} />|` : `${name}>|</${name}>`
					: undefined;
	return template === undefined ? undefined : { ...insertTemplate(value, anchor, caret, template), ahead: tailOf(template) };
}

/** What accepting `row` writes over the typed word from `anchor` to `caret`; a block before code on its line leaves that code on its own line. */
export function acceptRow(value: string, anchor: number, caret: number, want: CompletionWant, row: CompletionRow): EditAction {
	if (want === 'blocks') return insertTemplate(value, anchor, caret, SNIPPETS[row.label] ?? row.label, true);
	const template = row.insert ?? row.label;
	const action = insertTemplate(value, anchor, caret, template);
	return want === 'tags' ? { ...action, ahead: tailOf(template) } : action;
}

const LIST_NAMES: Readonly<Record<CompletionWant, string>> = {
	reason: 'Why there are no suggestions here',
	blocks: 'Blocks to insert',
	tags: 'Tags',
	attributes: 'Attributes',
	classes: 'Class names',
	specifiers: 'Files and packages',
	exports: 'Exports',
	names: 'Names in scope',
};

/** The list element and its rows, for one editor; rows carry the editor's scope class so its styles reach them. */
export function createListbox(input: HTMLTextAreaElement, onPick: (index: number) => void) {
	const scope = [...input.classList].filter((name) => name !== 'input');
	const part = (tag: string, name: string, text: string) => {
		const element = document.createElement(tag);
		element.classList.add(name, ...scope);
		element.textContent = text;
		return element;
	};
	const id = `${input.id || 'code'}-completions-${Math.random().toString(36).slice(2, 8)}`;
	const box = part('div', 'complete', '');
	box.popover = 'manual';
	const list = part('ul', 'rows', '');
	list.id = id;
	list.setAttribute('role', 'listbox');
	// The active row's description, one line under the rows; the active option points at it to be announced.
	const detail = part('p', 'detail', '');
	detail.id = `${id}-detail`;
	box.append(list, detail);
	// Keeps focus in the textarea, so the caret and the browser's undo stay with it.
	box.addEventListener('pointerdown', (event) => event.preventDefault());
	list.addEventListener('click', (event) => {
		const row = (event.target as Element).closest('[role="option"]');
		if (row && list.contains(row)) onPick([...list.children].indexOf(row));
	});
	input.parentElement!.append(box);
	input.setAttribute('aria-autocomplete', 'list');

	let side: 'above' | 'below' | undefined;

	/** Shows the list at `caret`, below it or above it, whichever has room inside `pane`. */
	function render(state: MenuState, caret: DOMRect | undefined, pane: DOMRect | undefined): void {
		if (state.phase !== MENU_OPEN || !caret || !pane || state.shown.length === 0) {
			side = undefined;
			if (box.matches(':popover-open')) box.hidePopover();
			input.removeAttribute('aria-controls');
			input.removeAttribute('aria-activedescendant');
			return;
		}
		const rows = state.shown.map((row, index) => {
			const item = part('li', 'option', '');
			item.id = `${id}-${index}`;
			item.setAttribute('role', 'option');
			if (state.want === 'reason') {
				item.classList.add('reason');
				item.setAttribute('aria-disabled', 'true');
				item.textContent = row.label;
				return item;
			}
			item.setAttribute('aria-selected', String(index === state.active));
			if (index === state.active && (row.doc || state.note)) item.setAttribute('aria-describedby', detail.id);
			item.append(part('code', 'word', labelOf(row)), part('span', 'kind', row.kind));
			return item;
		});
		list.replaceChildren(...rows);
		const active = state.shown[state.active];
		const next = state.want === 'blocks' && active && hasHeader(active.label) ? 'Then Tab moves into the block.' : '';
		// The row's description is clipped to two lines; the note and the hint are short and always shown whole.
		detail.replaceChildren(
			...(active?.doc ? [part('span', 'about', active.doc)] : []),
			...[state.note ?? '', next].filter(Boolean).map((line) => part('span', 'more', line)),
		);
		list.setAttribute('aria-label', LIST_NAMES[state.want]);
		box.dataset.want = state.want;
		box.toggleAttribute('data-last-good', state.fromLastGood);
		if (!box.matches(':popover-open')) box.showPopover();
		box.style.maxHeight = '';
		const top = Math.max(pane.top, 0);
		const bottom = Math.min(pane.bottom, innerHeight);
		const below = bottom - caret.bottom - 6;
		const above = caret.top - top - 6;
		const natural = box.offsetHeight;
		// The side chosen on opening stays until the list closes, unless that side can no longer hold a few rows.
		const fits = (room: number) => room >= Math.min(natural, 66);
		if (side === undefined || !fits(side === 'above' ? above : below)) side = below < natural && above > below ? 'above' : 'below';
		const upward = side === 'above';
		const room = Math.max(upward ? above : below, 0);
		const height = Math.min(natural, room);
		box.style.maxHeight = `${height}px`;
		box.style.top = `${upward ? caret.top - height - 4 : caret.bottom + 4}px`;
		const right = Math.min(pane.right, innerWidth) - box.offsetWidth - 4;
		box.style.left = `${Math.max(Math.max(pane.left, 0) + 4, Math.min(caret.left, right))}px`;
		rows[state.active]?.scrollIntoView({ block: 'nearest' });
		input.setAttribute('aria-controls', id);
		input.setAttribute('aria-activedescendant', rows[state.active]?.id ?? '');
	}

	return {
		render,
		dispose() {
			render({ phase: MENU_CLOSED }, undefined, undefined);
			box.remove();
			input.removeAttribute('aria-autocomplete');
		},
	};
}
