// The pieces panel under a block that asked for it: the entry file's compiled pieces, lit from the line under the pointer or the caret.
import type { CodeEditor } from './editor.ts';
import type { CodePiece, CodePieces, CompiledModule } from './protocol.ts';

export type PiecesView = {
	/** Shows the pieces of one build; `code` is the entry file as it was compiled. */
	show(pieces: CodePieces, code: string, modules: readonly CompiledModule[]): void;
	/** The newest edit did not build: the last build's pieces stay, marked as from it. */
	stale(): void;
	dispose(): void;
};

const SAYS: Readonly<Record<string, (detail?: string) => string>> = {
	state: () => 'a value the page keeps',
	computed: () => 'a value calculated from others',
	element: () => 'a variable for an element',
	prop: () => 'a value passed in',
	'event-handler': (detail) => `runs on ${detail ?? 'an event'}`,
	'callback-prop': (detail) => `the function passed as ${detail ?? 'a prop'}`,
	'dom-update': (detail) => `rewrites the <${detail ?? 'element'}>`,
	'branch-update': (detail) => `picks which @${detail ?? 'if'} part shows`,
	'async-boundary-update': () => 'picks which @try part shows',
	'sync-computed-derive': () => 'calculates a value',
	'async-computed-runner': () => 'loads a value',
	'state-initializer': () => 'calculates a first value',
	'shared-seed': () => 'fills a shared value',
	behavior: () => 'runs a behaviour',
};

const says = (piece: CodePiece) => SAYS[piece.kind]?.(piece.detail) ?? piece.kind;

/** The 0-based rows of `code` that `start..end` covers. */
export function rowsOf(code: string, start: number, end: number): readonly [number, number] {
	const first = code.slice(0, start).split('\n').length - 1;
	return [first, first + (code.slice(start, Math.max(start, end)).split('\n').length - 1)];
}

/** The pieces a row lights: those whose span covers any of it. */
export function piecesOnRow(pieces: readonly CodePiece[], code: string, row: number): CodePiece[] {
	return pieces.filter((piece) => {
		if (piece.start === undefined || piece.end === undefined) return false;
		const [first, last] = rowsOf(code, piece.start, piece.end);
		return row >= first && row <= last;
	});
}

export function createPiecesView(panel: HTMLElement, editor: CodeEditor, input: HTMLTextAreaElement): PiecesView {
	const scope = [...panel.classList].filter((name) => name !== 'pieces');
	const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text?: string) => {
		const element = document.createElement(tag);
		element.className = [name, ...scope].join(' ');
		if (text !== undefined) element.textContent = text;
		return element;
	};
	const list = panel.querySelector<HTMLElement>('[data-code-pieces-list]')!;
	const said = panel.querySelector<HTMLElement>('[data-code-pieces-said]')!;
	const caption = panel.querySelector<HTMLElement>('[data-code-pieces-caption]')!;
	const emitted = panel.querySelector<HTMLElement>('[data-code-pieces-code]')!;
	const listening = new AbortController();
	const { signal } = listening;
	let shown: CodePieces = { file: '', pieces: [] };
	let code = '';
	let modules = new Map<string, string>();
	let items: HTMLLIElement[] = [];
	let hoverRow: number | undefined;
	let caretRow: number | undefined;
	let focused: number | undefined;
	// A rebuild removes the focused button; its blur must not unlight the piece that comes back.
	let rebuilding = false;

	const current = () => input.value === code.replace(/\n$/, '');

	function wash(): void {
		const registry = globalThis.CSS?.highlights;
		if (!registry) return;
		registry.delete('code-piece');
		registry.delete('code-pieces');
		if (!current()) return;
		const lit = litPieces();
		const all = new Highlight();
		const on = new Highlight();
		for (const piece of shown.pieces) {
			if (piece.start === undefined || piece.end === undefined) continue;
			const range = editor.rangeOf(piece.start, piece.end);
			if (!range) continue;
			(lit.includes(piece) ? on : all).add(range);
		}
		registry.set('code-pieces', all);
		registry.set('code-piece', on);
	}

	function litPieces(): CodePiece[] {
		if (focused !== undefined) return shown.pieces[focused] ? [shown.pieces[focused]!] : [];
		const row = hoverRow ?? caretRow;
		return row === undefined || !current() ? [] : piecesOnRow(shown.pieces, code, row);
	}

	function render(): void {
		const lit = litPieces();
		for (const [index, item] of items.entries()) {
			const piece = shown.pieces[index]!;
			item.dataset.on = lit.length === 0 ? 'rest' : lit.includes(piece) ? 'yes' : 'no';
		}
		const row = hoverRow ?? caretRow;
		const piece = focused === undefined ? undefined : shown.pieces[focused];
		if (piece) caption.textContent = piece.start === undefined ? `${piece.id}: the compile names no line for it.` : `${piece.id} came from line ${rowsOf(code, piece.start, piece.end ?? piece.start)[0] + 1}.`;
		else if (row !== undefined && current())
			caption.textContent = lit.length === 0 ? `Line ${row + 1} made no piece of its own.` : `Line ${row + 1} became ${lit.map((p) => p.id).join(', ')}.`;
		else caption.textContent = 'Point at a line of code, or a piece.';
		const source = piece?.module ? modules.get(piece.module) : undefined;
		emitted.hidden = !piece;
		emitted.textContent = piece ? (source ?? (piece.node ? 'A node is a value the page keeps; it has no code of its own.' : 'This build ships it with the component.')) : '';
		wash();
	}

	function line(piece: CodePiece): string {
		if (piece.start === undefined) return 'no line';
		const [first, last] = rowsOf(code, piece.start, piece.end ?? piece.start);
		return first === last ? `line ${first + 1}` : `lines ${first + 1} to ${last + 1}`;
	}

	function build(): void {
		const hadFocus = items.findIndex((item) => item.contains(document.activeElement));
		const keep = hadFocus < 0 ? undefined : items[hadFocus]?.querySelector('.piece-id')?.textContent;
		items = shown.pieces.map((piece, index) => {
			const item = make('li', 'piece');
			item.dataset.kind = piece.node ? 'node' : piece.kind;
			const button = make('button', 'piece-button');
			button.type = 'button';
			button.append(make('code', 'piece-id', piece.id), make('span', 'piece-kind', piece.kind), make('span', 'piece-says', `${says(piece)}, ${line(piece)}`));
			const enter = () => {
				focused = index;
				render();
			};
			const leave = () => {
				if (rebuilding || focused !== index) return;
				focused = undefined;
				render();
			};
			button.addEventListener('pointerenter', enter);
			button.addEventListener('focus', enter);
			button.addEventListener('pointerleave', (event) => {
				if (event.pointerType !== 'touch' && document.activeElement !== button) leave();
			});
			button.addEventListener('blur', leave);
			button.addEventListener('click', () => {
				if (piece.start !== undefined) editor.select(piece.start, piece.end);
			});
			item.append(button);
			return item;
		});
		rebuilding = true;
		list.replaceChildren(...items);
		rebuilding = false;
		const again = shown.pieces.findIndex((piece) => piece.id === keep);
		if (keep === undefined) return;
		focused = again < 0 ? undefined : again;
		if (again >= 0) items[again]!.querySelector('button')!.focus({ preventScroll: true });
	}

	const caretMoved = () => {
		caretRow = document.activeElement === input ? input.value.slice(0, input.selectionStart).split('\n').length - 1 : undefined;
		render();
	};
	input.addEventListener(
		'pointermove',
		(event) => {
			const row = editor.rowAt(event.clientY);
			if (row === hoverRow) return;
			hoverRow = row;
			render();
		},
		{ signal },
	);
	input.addEventListener(
		'pointerleave',
		() => {
			hoverRow = undefined;
			render();
		},
		{ signal },
	);
	for (const type of ['keyup', 'click', 'focus', 'blur', 'select'] as const) input.addEventListener(type, caretMoved, { signal });
	document.addEventListener('selectionchange', () => document.activeElement === input && caretMoved(), { signal });
	// Typing moves the spans away from what was compiled: nothing is washed until the next build answers.
	input.addEventListener('input', () => wash(), { signal });

	return {
		show(pieces, compiled, built) {
			const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
			const nodes = pieces.pieces.filter((piece) => piece.node).length;
			const before = shown.pieces.map((piece) => piece.id).join();
			shown = pieces;
			code = compiled;
			modules = new Map(built.map((module) => [module.id, module.code]));
			if (focused !== undefined && focused >= pieces.pieces.length) focused = undefined;
			panel.dataset.state = 'built';
			const summary = `${count(pieces.pieces.length, 'piece', 'pieces')}: ${count(nodes, 'node', 'nodes')} and ${count(pieces.pieces.length - nodes, 'symbol', 'symbols')}.`;
			if (said.textContent !== summary || before !== pieces.pieces.map((piece) => piece.id).join()) said.textContent = summary;
			build();
			render();
		},
		stale() {
			panel.dataset.state = 'stale';
			said.textContent = 'This edit does not build yet, so these are the pieces of the last one that did.';
			render();
		},
		dispose() {
			listening.abort();
			globalThis.CSS?.highlights?.delete('code-piece');
			globalThis.CSS?.highlights?.delete('code-pieces');
		},
	};
}
