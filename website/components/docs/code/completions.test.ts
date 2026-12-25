import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Node } from '../../../../packages/compiler/node_modules/yuku/dist/index.js';
import { analyzeModule as analyze, findAll } from '../../../../packages/compiler/src/js-ast.ts';
import { describe, expect, it } from 'vitest';
import { findCodeBlocks } from '../../../tooling/code-blocks.ts';
import { PAGES_DIR, shippedPages } from '../../../tooling/docs-pages.ts';
import { HTML_ELEMENTS } from '../../../tooling/html-elements.ts';
import { CONSTRUCT_DOCS } from '../../../tooling/tsrx-docs.ts';
import { acceptRow, filterRows, insertTemplate, tagKeyAction, transitionMenu, MENU_ASKING, MENU_CLOSED, MENU_OPEN } from './completion-list.ts';
import { createCompleter, REASONS } from './completion-facts.ts';
import { applyEdit, closingPairText, type EditState } from './edit-commands.ts';
import type { CodeFile, CompletionRow } from './protocol.ts';

type Spanned = Node & { start: number; end: number };

/** `|` marks the caret, just after the character the reader typed. */
function complete(marked: string, files: readonly CodeFile[] = [], file = 'a.tsrx') {
	const completer = createCompleter();
	if (files.length > 0) completer.observe(files);
	const caret = marked.indexOf('|');
	return completer.complete(file, marked.replace('|', ''), caret);
}
const labels = (marked: string, files?: readonly CodeFile[], file?: string) =>
	complete(marked, files, file)?.rows.map((row) => row.label) ?? null;
/** As `complete`, for a sample whose own code may hold a `|`: the caret is given, not marked. */
function completeTypedAt(source: string, at: number, typed: string, files: readonly CodeFile[], file: string) {
	const completer = createCompleter();
	if (files.length > 0) completer.observe(files);
	return completer.complete(file, `${source.slice(0, at)}${typed}${source.slice(at)}`, at + typed.length);
}
/** The source with `typed` written at `at`, and the caret after it. */
const typedAt = (source: string, at: number, typed: string) => `${source.slice(0, at)}${typed}|${source.slice(at)}`;

const component = (inner: string) => `import { state } from '@markless/core';

export default function Shelf() @{
	let open = state(true);
	let tab = state('a');

	<section>
${inner}
	</section>
}
`;

const BASE = ['@if', '@for', '@switch', '@try', '@{'];

const statePage = readFileSync(new URL('../../../pages/concepts/state.mdx', import.meta.url), 'utf8');
const cart = findCodeBlocks(statePage, 'state.mdx')[0]!.files.find((file) => file.name.endsWith('.tsrx'))!.code;

/** Every place between an element's children: after its opening tag, before and after each child, before its closing tag. */
function childBoundaries(source: string): number[] {
	const module = analyze(source);
	const at = new Set<number>();
	for (const element of findAll(module.program, ['JSXElement', 'JSXFragment']) as unknown as Spanned[]) {
		const closing = (element as unknown as { closingElement?: Spanned | null; closingFragment?: Spanned }).closingElement ??
			(element as unknown as { closingFragment?: Spanned }).closingFragment;
		if (!closing) continue;
		const opening = (element as unknown as { openingElement?: Spanned; openingFragment?: Spanned });
		at.add((opening.openingElement ?? opening.openingFragment)!.end);
		at.add(closing.start);
		for (const child of (element as unknown as { children: Spanned[] }).children)
			if (child.type !== 'JSXText') at.add(child.start).add(child.end);
	}
	return [...at].sort((a, b) => a - b);
}

/** Places that are script or tag syntax: inside every identifier, attribute and expression container. */
function scriptPlaces(source: string): number[] {
	const module = analyze(source);
	const nodes = findAll(module.program, ['Identifier', 'JSXAttribute', 'JSXExpressionContainer', 'Literal', 'JSXIdentifier']) as unknown as Spanned[];
	return nodes.filter((node) => node.end - node.start > 1).map((node) => node.start + 1);
}

describe('@ completions at every place a block may start', () => {
	const boundaries = childBoundaries(cart);

	it('finds the places to try', () => {
		expect(boundaries.length).toBeGreaterThan(15);
	});

	it('offers the blocks at each child boundary of the State page sample, the caret touching the code or not', () => {
		for (const at of boundaries) expect(labels(typedAt(cart, at, '@')), `@ at ${at}`).toEqual(BASE);
	});

	it('offers them on an empty line at each depth', () => {
		for (const at of boundaries) {
			const lineStart = cart.lastIndexOf('\n', at - 1) + 1;
			const indent = /^\t*/.exec(cart.slice(lineStart))![0];
			const fresh = `${cart.slice(0, at)}\n${indent}@|${cart.slice(at)}`;
			expect(labels(fresh), `new line at ${at}`).toEqual(BASE);
		}
	});

	it('offers nothing in script code, attributes, expressions, tag names or at the top level', () => {
		for (const at of scriptPlaces(cart)) expect(labels(typedAt(cart, at, '@')), `@ at ${at}`).toBeNull();
		expect(labels(`@|${cart}`)).toBeNull();
		expect(labels(`${cart}@|`)).toBeNull();
		const body = cart.indexOf('let cart');
		expect(complete(typedAt(cart, body, '@'))?.want).toBe('reason');
	});

	const contexts: Record<string, [string, string[]]> = {
		'@if': ['\t\t@if (open) {\n\t\t\t<p>Open</p>\n\t\t}', ['@else if', '@else']],
		'@else if chain': ['\t\t@if (open) {\n\t\t\t<p>a</p>\n\t\t} @else if (tab) {\n\t\t\t<p>b</p>\n\t\t}', ['@else if', '@else']],
		'@for': ["\t\t@for (const item of ['a']; key item) {\n\t\t\t<p>{item}</p>\n\t\t}", ['@empty']],
		'@try with @catch': ['\t\t@try {\n\t\t\t<p>a</p>\n\t\t} @catch (error) {\n\t\t\t<p>b</p>\n\t\t}', ['@pending']],
		'@try with @pending': ['\t\t@try {\n\t\t\t<p>a</p>\n\t\t} @pending {\n\t\t\t<p>b</p>\n\t\t}', ['@catch']],
	};
	for (const [name, [block, next]] of Object.entries(contexts))
		it(`offers ${next.join(' and ')} after ${name}, on its line, a new line, or before the next element`, () => {
			const source = component(`${block}\n\t\t<p>Next</p>`);
			const end = source.indexOf('\n\t\t<p>Next');
			expect(labels(typedAt(source, end, ' @'))).toEqual([...next, ...BASE]);
			expect(labels(typedAt(source, end, '@'))).toEqual([...next, ...BASE]);
			expect(labels(typedAt(source, end, '\n\t\t@'))).toEqual([...next, ...BASE]);
			expect(labels(typedAt(source, source.indexOf('<p>Next'), '@'))).toEqual([...next, ...BASE]);
		});

	it('offers no @else after an @if chain that already ends in one', () => {
		const chain = component('\t\t@if (open) {\n\t\t\t<p>a</p>\n\t\t} @else {\n\t\t\t<p>c</p>\n\t\t}\n\t\t@|');
		expect(labels(chain)).toEqual(BASE);
	});

	it('offers @case and @default between the cases of an @switch, and @default only once', () => {
		const cases = "\t\t@switch (tab) {\n\t\t\t@case 'a': {\n\t\t\t\t<p>a</p>\n\t\t\t}\n\t\t}";
		const source = component(cases);
		const between = source.indexOf('\n\t\t}');
		expect(labels(typedAt(source, between, '\n\t\t\t@'))).toEqual(['@case', '@default']);
		expect(labels(typedAt(source, source.indexOf("@case 'a'"), '@'))).toEqual(['@case', '@default']);
		const withDefault = component('\t\t@switch (tab) {\n\t\t\t@default: {\n\t\t\t\t<p>z</p>\n\t\t\t}\n\t\t\t@|\n\t\t}');
		expect(labels(withDefault)).toEqual(['@case']);
	});

	it('offers the block keywords inside each arm, touching the arm’s content or not', () => {
		const arm = component('\t\t@if (open) {\n\t\t\t<p>a</p>\n\t\t}');
		expect(labels(typedAt(arm, arm.indexOf('<p>a'), '@'))).toEqual(BASE);
		expect(labels(typedAt(arm, arm.indexOf('</p>') + 4, '@'))).toEqual(BASE);
		const direct = `import { state } from '@markless/core';\nexport default function A() @{\n\tlet open = state(true);\n\t@if (open) {\n\t\t<p>a</p>\n\t}\n}\n`;
		expect(labels(typedAt(direct, direct.indexOf('<p>a'), '@'))).toEqual(BASE);
	});

	it('takes each row’s kind and description from CONSTRUCT_DOCS', () => {
		for (const row of complete(component('\t\t@|'))!.rows) {
			expect(row.kind).toBe(CONSTRUCT_DOCS[row.label]!.kind);
			expect(row.doc).toBe(CONSTRUCT_DOCS[row.label]!.doc);
		}
	});

	it('falls back to the last version that parsed when the code does not parse, and says so', () => {
		const completer = createCompleter();
		const good = component('\t\t@if (open) {\n\t\t\t<p>a</p>\n\t\t}\n\t\t');
		completer.observe([{ name: 'a.tsrx', code: good }]);
		const broken = good.replace('<section>', '<section class=>');
		const marked = typedAt(broken, broken.indexOf('\n\t</section>'), '@');
		const answer = completer.complete('a.tsrx', marked.replace('|', ''), marked.indexOf('|'));
		expect(answer?.fromLastGood).toBe(true);
		expect(answer?.rows.map((row) => row.label)).toEqual(['@else if', '@else', ...BASE]);
	});

	it('answers nothing when the code has never parsed', () => {
		expect(labels(component('\t\t<p class=>\n\t\t@|'))).toBeNull();
	});
});

describe('tag completions', () => {
	it('offers HTML tags at every child boundary, with the element the caret sits in to close first', () => {
		for (const at of childBoundaries(cart)) {
			const rows = labels(typedAt(cart, at, '<'))!;
			expect(rows, `< at ${at}`).toContain('div');
			expect(rows[0], `< at ${at}`).toMatch(/^\//);
		}
		expect(labels(typedAt(cart, cart.indexOf('\t</section>'), '<'))?.[0]).toBe('/section');
	});

	it('takes each element’s description from HTML_ELEMENTS and inserts both tags, or a void tag', () => {
		const rows = complete(component('\t\t<|'))!.rows;
		const p = rows.find((row) => row.label === 'p')!;
		expect(p.doc).toBe(HTML_ELEMENTS.p);
		expect(p.insert).toBe('p|></p>');
		expect(rows.find((row) => row.label === 'img')!.insert).toBe('img| />');
	});

	it('offers the components the file declares or imports, and no other capitalised name', () => {
		const source = `import Badge from './badge.tsrx';\nconst LATE = ['a'];\nconst Card = () => <b />;\nfunction Note() @{\n\t<p>n</p>\n}\nexport default function A() @{\n\t<div>\n\t\t<|\n\t</div>\n}\n`;
		const files = [
			{ name: 'a.tsrx', code: source.replace('|', '') },
			{ name: 'badge.tsrx', code: 'export default function Badge() @{\n\t<b>1</b>\n}\n' },
		];
		const rows = complete(source, files)!.rows;
		expect(rows.filter((row) => row.kind === 'component').map((row) => row.label)).toEqual(['Badge', 'Card', 'Note']);
		expect(rows.map((row) => row.label)).not.toContain('LATE');
	});

	it('lists components first, then the common elements in order, then the rest', () => {
		const source = `function Note() @{\n\t<p>n</p>\n}\nexport default function A() @{\n\t<div>\n\t\t<|\n\t</div>\n}\n`;
		const rows = labels(source)!;
		expect(rows.slice(0, 7)).toEqual(['/div', 'Note', '>', 'div', 'p', 'span', 'button']);
		expect(rows.indexOf('abbr')).toBeGreaterThan(rows.indexOf('label'));
	});

	it('shows the closing tag only once the reader has typed </', () => {
		const rows = complete(component('\t\t<|'))!.rows;
		expect(filterRows(rows, '', 'tags')[0]!.label).not.toMatch(/^\//);
		expect(filterRows(rows, '', 'tags').some((row) => row.label.startsWith('/'))).toBe(false);
		expect(filterRows(rows, '/', 'tags').map((row) => row.label)).toEqual(['/section']);
	});

	it('offers nothing after < in script code', () => {
		expect(labels(typedAt(cart, cart.indexOf('cart >= 6') + 5, '<'))).toBeNull();
	});
});

describe('attribute completions', () => {
	it('offers attributes after a tag name and a space, leaving out the ones written', () => {
		const rows = labels(component('\t\t<p class="a" |>x</p>'))!;
		expect(rows).toContain('id');
		expect(rows).toContain('onClick');
		expect(rows).not.toContain('class');
	});

	it('offers them while the reader types a name, and inserts a value to fill', () => {
		const answer = complete(component('\t\t<button o|>x</button>'))!;
		expect(answer.want).toBe('attributes');
		const value = component('\t\t<button o>x</button>');
		const at = value.indexOf(' o>') + 1;
		const row = answer.rows.find((entry) => entry.label === 'onClick')!;
		const next = applyEdit({ value, selectionStart: at + 1, selectionEnd: at + 1 }, acceptRow(value, at, at + 1, 'attributes', row));
		expect(next.value).toContain('<button onClick={}>x</button>');
		expect(next.value[next.selectionStart - 1]).toBe('{');
	});

	it('offers a component’s declared props, from this file or another', () => {
		const badge = `export default function Badge({ value, tone }: { value: number; tone?: string; size?: number }) @{\n\t<b>{value}</b>\n}\n`;
		const app = `import Badge from './badge.tsrx';\nexport default function A() @{\n\t<Badge value={1} |/>\n}\n`;
		const files = [
			{ name: 'a.tsrx', code: app.replace('|', '') },
			{ name: 'badge.tsrx', code: badge },
		];
		expect(labels(app, files)).toEqual(['tone', 'size']);
	});
});

describe('class name completions', () => {
	const css = '.wizvite { display: grid; }\n.wizvite img { width: 6rem; }\n.yes, .maybe:hover { color: red; }\n';
	const files = (code: string) => [
		{ name: 'a.tsrx', code },
		{ name: 'style.css', code: css },
	];

	it('offers the classes the block’s CSS defines, in a new class list or after a space', () => {
		const source = component('\t\t<p class="|">x</p>');
		expect(labels(source, files(source.replace('|', '')))).toEqual(['wizvite', 'yes', 'maybe']);
		const second = component('\t\t<p class="yes |">x</p>');
		expect(labels(second, files(second.replace('|', '')))).toEqual(['wizvite', 'maybe']);
	});

	it('reads classes from a <style> element in the file too', () => {
		const source = `export default function A() @{\n\t<div>\n\t\t<p class="|">x</p>\n\t\t<style>.note { color: red; }</style>\n\t</div>\n}\n`;
		expect(labels(source, [{ name: 'a.tsrx', code: source.replace('|', '') }])).toEqual(['note']);
	});

	it('offers nothing in another attribute’s string', () => {
		const source = component('\t\t<p title="|">x</p>');
		expect(labels(source, files(source.replace('|', '')))).toBeNull();
	});
});

describe('import completions', () => {
	const files = [
		{ name: 'a.tsrx', code: '' },
		{ name: 'badge.tsrx', code: 'export const tone = 1;\nexport default function Badge() @{\n\t<b>b</b>\n}\n' },
		{ name: 'style.css', code: '.a { color: red; }' },
	];

	it('offers the block’s other files and the packages in an import string', () => {
		expect(labels("import '|';\n", files)).toEqual(['./badge.tsrx', './style.css', '@markless/core', '@markless/ui', '@markless/web', '@markless/router']);
		expect(labels("import { state } from '|';\n", files)?.[0]).toBe('./badge.tsrx');
	});

	it('offers what a package or a block file exports, leaving out the names imported', () => {
		const core = labels("import { state, s| } from '@markless/core';\n")!;
		expect(core).toContain('shared');
		expect(core).toContain('storage');
		expect(core).not.toContain('state');
		expect(labels("import {|} from './badge.tsrx';\n", files)).toEqual(['tone']);
		expect(labels("import { state, |} from '@markless/core';\n")).toContain('computed');
		expect(labels("import X |from '@markless/core';\n")).toBeNull();
	});
});

describe('names in scope', () => {
	const counter = (inner: string) => `import { computed, state } from '@markless/core';
import { format } from './format.ts';

const LIMIT = 9;

export default function Counter({ step }: { step: number }) @{
	let count = state(0);
	const doubled = computed(() => count * 2);
	function reset() {
		count = 0;
	}

	<section>
${inner}
	</section>
}
`;
	const names = (marked: string) => complete(marked)?.rows.map((row) => `${row.label}:${row.kind}`) ?? null;
	const all = [
		'count:Watched value',
		'doubled:Derived value',
		'reset:function',
		'step:parameter',
		'computed:import',
		'state:import',
		'format:import',
		'LIMIT:constant',
		'Counter:function',
	];

	it('offers locals, params, imports, state and computed inside { }', () => {
		expect(names(counter('\t\t<p>{c|}</p>'))).toEqual(all);
	});

	it('offers them in a handler body, with the handler’s own parameters first', () => {
		expect(names(counter('\t\t<button onClick={(event) => { c| }}>Go</button>'))).toEqual(['event:parameter', ...all]);
	});

	it('reads the inner name when one shadows another', () => {
		const rows = names(counter('\t\t<button onClick={(count) => c|}>Go</button>'))!;
		expect(rows.filter((row) => row.startsWith('count:'))).toEqual(['count:parameter']);
	});

	it('offers nothing for a member, a declared name, text or a tag', () => {
		expect(names(counter('\t\t<p>{count.t|}</p>'))).toBeNull();
		expect(names(counter('\t\t<button onClick={() => { const c| = 1; }}>Go</button>'))).toBeNull();
		expect(names(counter('\t\t<p>Hello th|</p>'))).toBeNull();
		expect(names(counter('\t\t<sec|'))).toBeNull();
	});

	it('leaves a name out of its own initializer, so a one-letter name does not end the list', () => {
		const rows = names(counter('\t\t<button onClick={() => { const r = r| }}>Go</button>'))!;
		expect(rows).toContain('reset:function');
		expect(rows.some((row) => row.startsWith('r:'))).toBe(false);
	});

	it('offers names right after an operator', () => {
		expect(names(counter('\t\t<p>{count + d|}</p>'))?.[0]).toBe('count:Watched value');
	});
});

describe('the completion list', () => {
	const rows = ['@if', '@else if', '@else', '@for', '@{'].map((label) => ({ label, kind: '', doc: '' }));

	it('filters by what the reader typed from the anchor', () => {
		expect(filterRows(rows, '@', 'blocks').map((row) => row.label)).toEqual(['@if', '@else if', '@else', '@for', '@{']);
		expect(filterRows(rows, '@el', 'blocks').map((row) => row.label)).toEqual(['@else if', '@else']);
		expect(filterRows(rows, '@else ', 'blocks').map((row) => row.label)).toEqual(['@else if']);
		expect(filterRows(rows, '@x', 'blocks')).toEqual([]);
		const named = ['count', 'Counter', 'doubled'].map((label) => ({ label, kind: '', doc: '' }));
		expect(filterRows(named, 'co', 'names').map((row) => row.label)).toEqual(['count', 'Counter']);
		expect(filterRows(named, 'count', 'names')).toEqual([]);
	});

	const accept = (value: string, anchor: number, caret: number, label: string) => {
		const row: CompletionRow = { label, kind: '', doc: '' };
		const next = applyEdit({ value, selectionStart: caret, selectionEnd: caret }, acceptRow(value, anchor, caret, 'blocks', row));
		return `${next.value.slice(0, next.selectionStart)}[${next.value.slice(next.selectionStart, next.selectionEnd)}]${next.value.slice(next.selectionEnd)}`;
	};

	it('gives a block with a header a second stop in its body, and one without a header the body at once', () => {
		const rows = complete(component('\t\t@|'))!.rows;
		const value = component('\t\t@');
		const caret = value.indexOf('\t\t@') + 3;
		const accept = (label: string) => acceptRow(value, caret - 1, caret, 'blocks', rows.find((row) => row.label === label) ?? { label, kind: '', doc: '' });
		const ifs = accept('@if');
		const next = applyEdit({ value, selectionStart: caret, selectionEnd: caret }, ifs);
		expect(next.value.slice(next.selectionStart, next.selectionEnd)).toBe('true');
		expect(next.value[ifs.stop!.end]).toBe('{');
		expect(next.value.slice(ifs.stop!.at - 3, ifs.stop!.at + 3)).toBe('\t\t\t\n\t\t');
		for (const label of ['@for', '@switch']) expect(accept(label).stop).toBeDefined();
		for (const label of ['@try', '@{']) {
			const action = accept(label);
			expect(action.stop).toBeUndefined();
			expect(action.select!.start).toBe(action.select!.end);
		}
	});

	it('inserts @if with a placeholder test selected, so the block builds while the reader types over it', () => {
		const value = '\t<div>\n\t\t@i\n\t</div>';
		const anchor = value.indexOf('@');
		expect(accept(value, anchor, anchor + 2, '@if')).toBe('\t<div>\n\t\t@if ([true]) {\n\t\t\t\n\t\t}\n\t</div>');
	});

	it('inserts each arm with the caret or a selected placeholder where the reader writes next', () => {
		const at = (label: string) => accept('\t\t} @', 4, 5, label);
		expect(at('@else')).toBe('\t\t} @else {\n\t\t\t[]\n\t\t}');
		expect(at('@else if')).toBe('\t\t} @else if ([false]) {\n\t\t\t\n\t\t}');
		expect(at('@pending')).toBe('\t\t} @pending {\n\t\t\t[]\n\t\t}');
		expect(at('@catch')).toBe('\t\t} @catch (error) {\n\t\t\t[]\n\t\t}');
		expect(at('@empty')).toBe('\t\t} @empty {\n\t\t\t[]\n\t\t}');
		expect(at('@case')).toBe("\t\t} @case ['']: {\n\t\t\t\n\t\t}");
		expect(at('@default')).toBe('\t\t} @default: {\n\t\t\t[]\n\t\t}');
		expect(at('@{')).toBe('\t\t} @{\n\t\t\t[]\n\t\t}');
		expect(at('@try')).toBe('\t\t} @try {\n\t\t\t[]\n\t\t} @pending {\n\t\t\t\n\t\t}');
		expect(at('@switch')).toBe("\t\t} @switch (['']) {\n\t\t\t@default: {\n\t\t\t\t\n\t\t\t}\n\t\t}");
		expect(at('@for')).toBe('\t\t} @for (const item of [[]]; key item) {\n\t\t\t\n\t\t}');
	});

	it('writes a row’s own insert, placing the caret at its mark', () => {
		const next = applyEdit({ value: '<', selectionStart: 1, selectionEnd: 1 }, insertTemplate('<', 1, 1, 'p>|</p>'));
		expect(next).toEqual(expect.objectContaining({ value: '<p></p>', selectionStart: 3, selectionEnd: 3 }));
	});

	it('moves only through the lifecycle closed, asking, open', () => {
		const asking = transitionMenu({ phase: MENU_CLOSED }, { phase: MENU_ASKING, caret: 3, ask: 1 });
		expect(asking.phase).toBe(MENU_ASKING);
		const open = { phase: MENU_OPEN, want: 'blocks', anchor: 3, rows, shown: rows, active: 0, fromLastGood: false } as const;
		expect(transitionMenu(asking, open).phase).toBe(MENU_OPEN);
		expect(transitionMenu(open, { ...open, active: 1 }).phase).toBe(MENU_OPEN);
		expect(transitionMenu(open, { phase: MENU_CLOSED }).phase).toBe(MENU_CLOSED);
		expect(transitionMenu(asking, { phase: MENU_CLOSED }).phase).toBe(MENU_CLOSED);
		expect(() => transitionMenu({ phase: MENU_CLOSED }, open)).toThrow();
		expect(() => transitionMenu(open, { ...open, anchor: 9 })).toThrow();
		expect(() => transitionMenu(open, { ...open, want: 'names' })).toThrow();
	});
});

/** The text with `|` at the caret, after `action` on `value` with the caret at `caret`. */
function marked(value: string, caret: number, action: ReturnType<typeof tagKeyAction>) {
	if (!action) return undefined;
	const next = applyEdit({ value, selectionStart: caret, selectionEnd: caret }, action);
	return `${next.value.slice(0, next.selectionStart)}|${next.value.slice(next.selectionEnd)}`;
}

describe('a tag name typed by hand', () => {
	const rows = complete(component('\t\t<|'))!.rows;
	/** Presses `key` after `<name` with the tag list open on `rows`; the line written, `|` at the caret. */
	const press = (name: string, key: string, list: readonly CompletionRow[] = rows) => {
		const value = `\t\t<${name}`;
		const result = marked(value, value.length, tagKeyAction(value, 3, value.length, key, list));
		return result?.slice(2);
	};

	it('takes a space as accepting the tag, leaving the caret where its attributes go', () => {
		expect(press('p', ' ')).toBe('<p |></p>');
		expect(press('section', ' ')).toBe('<section |></section>');
		expect(press('img', ' ')).toBe('<img | />');
	});

	it('takes > as accepting the tag with the caret in its content, and closes a void tag', () => {
		expect(press('p', '>')).toBe('<p>|</p>');
		expect(press('img', '>')).toBe('<img />|');
	});

	it('takes a space after part of a name as the row it highlights', () => {
		const shown = filterRows(rows, 'butt', 'tags');
		const value = '\t\t<butt';
		expect(marked(value, value.length, tagKeyAction(value, 3, value.length, ' ', rows, shown[0]))?.slice(2)).toBe('<button |></button>');
		expect(marked(value, value.length, tagKeyAction(value, 3, value.length, '>', rows, shown[0]))?.slice(2)).toBe('<butt>|</butt>');
	});

	it('marks the text it writes after the caret as its own, for typing over', () => {
		const value = '\t\t<p';
		expect(tagKeyAction(value, 3, value.length, ' ', rows)?.ahead).toBe('></p>');
		expect(tagKeyAction(value, 3, value.length, '>', rows)?.ahead).toBe('</p>');
		const row = rows.find((entry) => entry.label === 'span')!;
		const accepted = acceptRow('\t\t<sp', 3, 5, 'tags', row);
		expect(marked('\t\t<sp', 5, accepted)?.slice(2)).toBe('<span|></span>');
		expect(accepted.ahead).toBe('></span>');
	});

	it('takes / as a self-closing tag', () => {
		expect(press('img', '/')).toBe('<img />|');
		expect(press('div', '/')).toBe('<div />|');
	});

	it('writes a name no row has, such as a custom element, the same way', () => {
		expect(press('my-card', ' ')).toBe('<my-card |></my-card>');
		expect(press('my-card', '>')).toBe('<my-card>|</my-card>');
		expect(press('Badge', ' ', [])).toBe('<Badge |></Badge>');
	});

	it('takes > after a closing tag row it matches, and leaves every other key and name alone', () => {
		const closing = [{ label: '/section', kind: 'closing tag', doc: '', insert: '/section>' }, ...rows];
		expect(press('/section', '>', closing)).toBe('</section>|');
		expect(press('/sec', '>', closing)).toBeUndefined();
		expect(press('/section', ' ', closing)).toBeUndefined();
		expect(press('', ' ')).toBeUndefined();
		expect(press('p', 'x')).toBeUndefined();
		expect(press('p q', ' ')).toBeUndefined();
	});
});

describe('typing > at the end of an opening tag', () => {
	const edit = (marked: string) => {
		const completer = createCompleter();
		const caret = marked.indexOf('|');
		return completer.afterTyping('a.tsrx', marked.replace('|', ''), caret);
	};

	it('inserts the closing tag when the element has none, the caret staying in its content', () => {
		const source = component('\t\t<p class="x">|');
		const caret = source.indexOf('|');
		expect(edit(source)).toEqual({ want: 'edit', start: caret, end: caret, value: '</p>' });
		expect(edit(component('\t\t<tabs.root value="a">|'))?.value).toBe('</tabs.root>');
		expect(edit(component('\t\t<div>|\n\t\t<p>x</p>'))?.value).toBe('</div>');
	});

	it('never removes a > the reader typed, even before one the tag already had', () => {
		expect(edit(component('\t\t<p class="x">|></p>'))).toBeNull();
	});

	it('closes a fragment the reader opens with <>, only where the result parses', () => {
		const source = component('\t\t<>|');
		expect(edit(source)).toEqual({ want: 'edit', start: source.indexOf('|'), end: source.indexOf('|'), value: '</>' });
		expect(edit('export default function A() @{\n\t<>|<p>a</p>\n\t<p>b</p>\n}\n')).toBeNull();
	});

	it('does nothing where the > already parses, for a void tag, or in script code', () => {
		expect(edit(component('\t\t<p class="x">|</p>'))).toBeNull();
		expect(edit(component('\t\t<img src="a.png">|'))).toBeNull();
		expect(edit(component('\t\t<p>{tab >| open}</p>'))).toBeNull();
		expect(edit(component('\t\t<p title="a>|">x</p>'))).toBeNull();
	});
});

describe('a tag typed by hand, then its attributes', () => {
	const css = '.wizvite { display: grid; }\n.yes { color: red; }\n';
	const blank = component('\t\t');
	const start = blank.indexOf('\t\t\n\t</section>') + 2;

	/** Types `<p` then a space at the start, with the tag list taking the space as the editor does. */
	function typedTag(): EditState {
		const value = `${blank.slice(0, start)}<p${blank.slice(start)}`;
		const tags = complete(typedAt(blank, start, '<'))!;
		expect(tags.want).toBe('tags');
		return applyEdit(
			{ value, selectionStart: start + 2, selectionEnd: start + 2 },
			tagKeyAction(value, tags.anchor, start + 2, ' ', tags.rows)!,
		);
	}
	const type = (state: EditState, text: string): EditState => {
		let next = state;
		for (const key of text) {
			const pair = closingPairText(next, key);
			next = pair.patch || pair.select
				? applyEdit(next, pair)
				: applyEdit(next, { patch: { value: key, start: next.selectionStart, end: next.selectionEnd, mode: 'end' } });
		}
		return next;
	};
	const at = (state: EditState) => `${state.value.slice(0, state.selectionEnd)}|${state.value.slice(state.selectionEnd)}`;

	it('offers attributes right after the space', () => {
		const rows = labels(at(typedTag()));
		expect(rows).toContain('class');
		expect(rows).toContain('onClick');
	});

	it('offers the stylesheet’s classes after class="', () => {
		const state = type(typedTag(), 'class="');
		const files = [{ name: 'a.tsrx', code: state.value }, { name: 'style.css', code: css }];
		expect(labels(at(state), files)).toEqual(['wizvite', 'yes']);
	});

	it('offers handlers after on', () => {
		const answer = complete(at(type(typedTag(), 'on')))!;
		expect(answer.want).toBe('attributes');
		expect(filterRows(answer.rows, 'on', 'attributes').map((row) => row.label)).toContain('onClick');
	});
});

describe('editing an opening tag’s name', () => {
	// Tag pairs were removed: the editor could not keep both names in step under undo, so it never edits the closing tag.
	it('leaves the closing tag to the reader, for typed keys and deletions alike', () => {
		const base = component('\t\t<div class="a">x</div>');
		const completer = createCompleter();
		completer.observe([{ name: 'a.tsrx', code: base }]);
		for (const typed of [base.replace('<div class', '<divs class'), base.replace('<div class', '<di class'), base.replace('<div class', '< class')])
			expect(completer.afterTyping('a.tsrx', typed, typed.indexOf('class') - 1)).toBeNull();
	});
});

describe('@ and < at every markup start of every <Code> sample on the site', () => {
	const pages = shippedPages();
	const samples = pages.flatMap((page) =>
		findCodeBlocks(readFileSync(join(PAGES_DIR, page), 'utf8'), page).flatMap((block, index) =>
			block.files.filter((file) => file.name.endsWith('.tsrx')).map((file) => ({ where: `${page} #${index} ${file.name}`, file, block })),
		),
	);

	/** The places a block or element may start: every child boundary, and in each `@{ }` body the stretch after its statements. */
	function markupStarts(source: string): number[] {
		const module = analyze(source);
		const at = new Set(childBoundaries(source));
		for (const node of findAll(module.program, 'JSXCodeBlock') as unknown as Array<Spanned & { body: Spanned[]; render: Spanned | null }>) {
			const last = node.body.at(-1);
			if (node.render) at.add(node.render.start);
			if (last && node.render) at.add(source.lastIndexOf('\n', node.render.start - 1));
		}
		return [...at].sort((a, b) => a - b);
	}

	/** Places in a `@{ }` body where markup cannot start: before each setup line. */
	function bodyGaps(source: string): number[] {
		return (findAll(analyze(source).program, 'JSXCodeBlock') as unknown as Array<{ body: Spanned[] }>).flatMap((node) => node.body.map((statement) => statement.start));
	}

	/** Places after the element a `@{ }` body shows, where a second element needs a wrapper to build. */
	function siblingPlaces(source: string): number[] {
		return (findAll(analyze(source).program, 'JSXCodeBlock') as unknown as Array<{ render: Spanned | null }>).flatMap((node) => (node.render ? [node.render.end] : []));
	}

	it('finds the site’s samples', () => {
		expect(samples.length).toBeGreaterThan(40);
	});

	// Every sample on the site takes 5 to 6 s on an M5 Pro, longer on a CI machine.
	it('offers the blocks and tags at each one, and the blocks nowhere in script code', () => {
		const failures: string[] = [];
		let checked = 0;
		for (const { where, file, block } of samples) {
			if (analyze(file.code).diagnostics.length > 0) {
				failures.push(`${where}: does not parse`);
				continue;
			}
			const files = block.files.map((entry) => ({ name: entry.name, code: entry.code }));
			for (const at of markupStarts(file.code)) {
				checked++;
				const line = file.code.slice(0, at).split('\n').length;
				if (!completeTypedAt(file.code, at, '@', files, file.name)?.rows.some((row) => row.label === '@if')) failures.push(`${where}: @ at line ${line}`);
				const tags = completeTypedAt(file.code, at, '<', files, file.name)?.rows.map((row) => row.label) ?? null;
				if (!tags?.includes('div') && !tags?.includes('svg')) failures.push(`${where}: < at line ${line}`);
				if (tags?.includes('div') && !tags.includes('>')) failures.push(`${where}: no <> at line ${line}`);
			}
			for (const at of siblingPlaces(file.code)) {
				checked++;
				const line = file.code.slice(0, at).split('\n').length;
				for (const [key, want, row] of [['@', 'blocks', '@if'], ['<', 'tags', '>']] as const) {
					const found = completeTypedAt(file.code, at, key, files, file.name);
					if (found?.want !== want || !found.rows.some((entry) => entry.label === row) || found.note !== REASONS.one)
						failures.push(`${where}: ${key} after the shown element at line ${line}`);
				}
			}
			for (const at of scriptPlaces(file.code))
				if (completeTypedAt(file.code, at, '@', files, file.name)) failures.push(`${where}: @ offered in script at ${at}`);
			for (const at of bodyGaps(file.code)) {
				const line = file.code.slice(0, at).split('\n').length;
				for (const key of ['@', '<'])
					if (completeTypedAt(file.code, at, key, files, file.name)?.want !== 'reason') failures.push(`${where}: ${key} at line ${line} is silent`);
			}
		}
		expect(failures).toEqual([]);
		expect(checked).toBeGreaterThan(600);
	}, 60_000);
});

describe('a reason instead of silence inside a component body', () => {
	const party = `import { state } from '@markless/core';

export default function Party() @{
	let guests = state(['Frodough']);
	const host = guests[0];

	<section class="doorway">
		<p>Hosted by {host}</p>
	</section>
}
`;
	const reason = (marked: string) => complete(marked);

	it('says markup goes after the setup lines, at the top of the body and between its lines', () => {
		for (const at of [party.indexOf('\tlet guests') + 1, party.indexOf('\tconst host') + 1])
			for (const key of ['@', '<'])
				expect(reason(typedAt(party, at, key)), `${key} at ${at}`).toMatchObject({ want: 'reason', rows: [{ label: REASONS.setup }] });
		const fresh = `${party.slice(0, party.indexOf('\tlet'))}\t@|\n${party.slice(party.indexOf('\tlet'))}`;
		expect(reason(fresh)).toMatchObject({ want: 'reason', rows: [{ label: REASONS.setup }] });
	});

	it('keeps completing after the element a block shows, saying under the rows that two need a wrapper', () => {
		const at = party.indexOf('</section>') + '</section>'.length;
		expect(reason(typedAt(party, at, '@'))).toMatchObject({ want: 'blocks', note: REASONS.one });
		const tags = reason(`${party.slice(0, at)}\n\t<|${party.slice(at)}`)!;
		expect(tags).toMatchObject({ want: 'tags', note: REASONS.one });
		expect(tags.rows.map((row) => row.label)).toEqual(expect.arrayContaining(['>', 'div', 'p']));
	});

	it('says the same under the rows for a second node in an @if arm, but not for an @else that continues the block', () => {
		const arm = party.replace('<p>Hosted by {host}</p>', '@if (host) {\n\t\t\t<p>Hosted by {host}</p>\n\t\t}');
		const at = arm.indexOf('</p>') + 4;
		expect(complete(typedAt(arm, at, '<'))).toMatchObject({ want: 'tags', note: REASONS.one });
		const after = arm.indexOf('\t\t}') + 3;
		expect(complete(typedAt(arm, after, '@'))?.note).toBeUndefined();
	});

	it('offers the fragment and its closing tag inside a fragment, as inside an element', () => {
		const fragment = party.replace('<section class="doorway">', '<>\n\t<section class="doorway">').replace('</section>\n}', '</section>\n\t</>\n}');
		const inside = fragment.indexOf('\t</>');
		const rows = labels(typedAt(fragment, inside, '<'))!;
		expect(rows[0]).toBe('/>');
		expect(rows).toContain('>');
		expect(labels(typedAt(fragment, inside, '@'))).toContain('@if');
		const row = complete(typedAt(fragment, inside, '<'))!.rows.find((entry) => entry.label === '>')!;
		expect(row).toMatchObject({ kind: 'fragment', insert: '>|</>' });
	});

	it('stays closed in script code and outside any component', () => {
		expect(reason(typedAt(party, party.indexOf("state(['") + 6, '@'))).toBeNull();
		expect(reason(typedAt(party, 0, '@'))).toBeNull();
		expect(reason(typedAt(party, party.indexOf('\nexport'), '@'))).toBeNull();
	});

	it('shows the reason until the next key and inserts nothing', () => {
		const rows = [{ label: REASONS.setup, kind: '', doc: '' }];
		expect(filterRows(rows, '', 'reason')).toHaveLength(1);
		expect(filterRows(rows, 'B', 'reason')).toEqual([]);
	});

	it('inserts its own empty block before the element, which keeps its own line, and never moves the element into it', () => {
		const at = party.indexOf('\t<section') + 1;
		const typed = `${party.slice(0, at)}@|${party.slice(at)}`;
		const answer = complete(typed)!;
		expect(answer.want).toBe('blocks');
		const value = typed.replace('|', 'i');
		const caret = at + 2;
		const row = answer.rows.find((entry) => entry.label === '@if')!;
		const next = applyEdit({ value, selectionStart: caret, selectionEnd: caret }, acceptRow(value, at, caret, 'blocks', row));
		expect(next.value).toContain('\t@if (true) {\n\t\t\n\t}\n\t<section class="doorway">\n\t\t<p>Hosted by {host}</p>');
		expect(next.value).not.toContain('}<section');
	});
});
