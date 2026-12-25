import {
	CHAT_MARKDOWN_REHYPE_PLUGINS,
	CHAT_MARKDOWN_REMARK_PLUGINS,
	CHAT_MARKDOWN_REMARK_PLUGINS_WITH_BREAKS,
	CHAT_USER_MARKDOWN_REMARK_PLUGINS,
} from '@t3tools/shared/markdownPipeline';
import type { Element, ElementContent, Root } from 'hast';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

/** A run of text in one inline style: bold, italic, struck, inline code or a link. */
export interface MarkdownRun {
	readonly key: string;
	readonly text: string;
	readonly bold: boolean;
	readonly italic: boolean;
	readonly struck: boolean;
	readonly code: boolean;
	readonly href: string;
	/** A line break, or blanks a user typed at the start of a line. */
	readonly keepsBlanks: boolean;
}

/** A run of code in one colour; line ends stand inside the text. */
export interface CodeRun {
	readonly key: string;
	readonly text: string;
	readonly color: string;
}

/**
 * One block of a message, flat: the timeline draws blocks and runs with plain elements, so a reply that streams
 * only adds, drops or rewrites rows. A list item knows its place; a table keeps its cells as runs.
 */
export interface MarkdownBlock {
	readonly key: string;
	readonly kind: 'p' | 'heading' | 'li' | 'quote' | 'pre' | 'hr' | 'table';
	readonly level: number;
	/** How far the lists around it push it in, in rem. */
	readonly indent: number;
	/** The CSS list marker of an item. */
	readonly marker: string;
	/** An item that opens or closes its list, or stands apart from its neighbours, keeps a paragraph's distance there. */
	readonly gap: 'none' | 'before' | 'after' | 'both';
	readonly task: 'none' | 'open' | 'done';
	readonly runs: readonly MarkdownRun[];
	readonly code: string;
	readonly language: string;
	/** The file a code block names, if it does. */
	readonly title: string;
	/** The file icon of a code block: its symbol and colour, once they are here. */
	readonly icon: string;
	readonly iconColor: string;
	readonly codeRuns: readonly CodeRun[];
	readonly head: readonly MarkdownCell[];
	readonly rows: readonly MarkdownRow[];
}

export interface MarkdownCell {
	readonly key: string;
	readonly runs: readonly MarkdownRun[];
}

export interface MarkdownRow {
	readonly key: string;
	readonly cells: readonly MarkdownCell[];
}

// T3 Code's chat pipeline (its remark and rehype plugins, sanitizing included), stopped at the HTML tree.
const pipelines = {
	agent: unified().use(remarkParse).use(CHAT_MARKDOWN_REMARK_PLUGINS).use(remarkRehype).use(CHAT_MARKDOWN_REHYPE_PLUGINS),
	// What a user typed keeps its line breaks.
	user: unified().use(remarkParse).use(CHAT_MARKDOWN_REMARK_PLUGINS_WITH_BREAKS).use(CHAT_USER_MARKDOWN_REMARK_PLUGINS).use(remarkRehype).use(CHAT_MARKDOWN_REHYPE_PLUGINS),
};
type Pipeline = (typeof pipelines)[keyof typeof pipelines];

interface Style {
	readonly bold: boolean;
	readonly italic: boolean;
	readonly struck: boolean;
	readonly code: boolean;
	readonly href: string;
	readonly keepsBlanks: boolean;
}

const PLAIN: Style = { bold: false, italic: false, struck: false, code: false, href: '', keepsBlanks: false };
const elements = (children: readonly ElementContent[]): Element[] => children.filter((child): child is Element => child.type === 'element');

function textOf(node: ElementContent): string {
	if (node.type === 'text') return node.value;
	if (node.type !== 'element') return '';
	return node.children.map(textOf).join('');
}

function runsOf(children: readonly ElementContent[], key: string, style: Style = PLAIN, out: MarkdownRun[] = []): MarkdownRun[] {
	for (const child of children) {
		if (child.type === 'text') {
			// The HTML tree writes a line end after a <br>, which a browser does not show.
			const text = out.at(-1)?.text === '\n' ? child.value.replace(/^\n/, '') : child.value;
			if (text !== '') out.push({ key: `${key}.${out.length}`, text, ...style });
			continue;
		}
		if (child.type !== 'element') continue;
		const tag = child.tagName;
		if (tag === 'br') out.push({ key: `${key}.${out.length}`, text: '\n', ...style, keepsBlanks: true });
		else if (tag === 'input') continue;
		else
			runsOf(child.children, key, {
				bold: style.bold || tag === 'strong' || tag === 'b',
				italic: style.italic || tag === 'em' || tag === 'i',
				struck: style.struck || tag === 'del' || tag === 's',
				code: style.code || tag === 'code',
				href: tag === 'a' && typeof child.properties.href === 'string' ? child.properties.href : style.href,
				keepsBlanks: style.keepsBlanks || 'dataLeadingWhitespace' in child.properties,
			}, out);
	}
	return out;
}

const EMPTY: Omit<MarkdownBlock, 'key' | 'kind' | 'indent'> = {
	level: 0,
	marker: '',
	gap: 'none',
	task: 'none',
	runs: [],
	code: '',
	language: '',
	title: '',
	icon: '',
	iconColor: '',
	codeRuns: [],
	head: [],
	rows: [],
};
const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const withoutFinalNewline = (code: string): string => (code.endsWith('\n') ? code.slice(0, -1) : code);
const BLOCK_TAGS = new Set(['p', 'ul', 'ol', 'pre', 'blockquote', 'table', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div', 'section']);

function cellsOf(row: Element, key: string): MarkdownCell[] {
	return elements(row.children)
		.filter((cell) => cell.tagName === 'th' || cell.tagName === 'td')
		.map((cell, index) => ({ key: `${key}.${index}`, runs: runsOf(cell.children, `${key}.${index}`) }));
}

/** The lists and quotes around a block. */
interface Around {
	readonly indent: number;
	readonly bullets: number;
	readonly numbers: number;
	readonly quoted: boolean;
}

const OUTSIDE: Around = { indent: 0, bullets: 0, numbers: 0, quoted: false };
const LIST_INDENT = 1.25;
const BULLETS = ['disc', 'circle', 'square'] as const;

function roman(value: number): string {
	const parts: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
	let rest = value;
	let out = '';
	for (const [size, letters] of parts) for (; rest >= size; rest -= size) out += letters;
	return out;
}

function letters(value: number): string {
	let out = '';
	for (let rest = value; rest > 0; rest = Math.floor((rest - 1) / 26)) out = String.fromCharCode(97 + ((rest - 1) % 26)) + out;
	return out;
}

/** Numbers inside numbers count in letters, then in roman numerals. */
function numberAt(depth: number, value: number): string {
	if (value < 1 || depth === 0) return `${value}.`;
	return `${depth === 1 ? letters(value) : roman(value)}.`;
}

function listBlocks(list: Element, key: string, around: Around, out: MarkdownBlock[]): void {
	const isNumbered = list.tagName === 'ol';
	const start = typeof list.properties.start === 'number' ? list.properties.start : 1;
	const items = elements(list.children).filter((item) => item.tagName === 'li');
	const widest = isNumbered ? numberAt(around.numbers, start + items.length - 1).length : 0;
	// A number of three digits and more needs a wider gutter than a list has.
	const indent = around.indent + Math.max(LIST_INDENT, widest * 0.5);
	items.forEach((item, position) => {
		const itemKey = `${key}.${position}`;
		const inline = item.children.filter((part) => part.type !== 'element' || !BLOCK_TAGS.has(part.tagName));
		const blocks = elements(item.children).filter((part) => BLOCK_TAGS.has(part.tagName));
		const isTight = inline.some((part) => textOf(part).trim() !== '');
		const first = blocks.at(0)?.tagName === 'p' ? blocks[0] : undefined;
		const box = findCheckbox(item);
		const opens = position === 0 || (!isTight && first !== undefined);
		const closes = position === items.length - 1 || (!isTight && first !== undefined);
		out.push({
			...EMPTY,
			key: `${itemKey}:li`,
			kind: 'li',
			indent,
			marker: box ? 'none' : isNumbered ? `"${numberAt(around.numbers, start + position)} "` : (BULLETS[Math.min(around.bullets, 2)] ?? 'disc'),
			gap: opens && closes ? 'both' : opens ? 'before' : closes ? 'after' : 'none',
			task: box ? (box.properties.checked === true ? 'done' : 'open') : 'none',
			runs: runsOf(isTight ? inline : (first?.children ?? []), itemKey),
		});
		const inside = { ...around, indent, bullets: around.bullets + (isNumbered ? 0 : 1), numbers: around.numbers + (isNumbered ? 1 : 0) };
		blocksOf(isTight ? blocks : blocks.filter((part) => part !== first), itemKey, inside, out);
	});
}

function findCheckbox(item: Element): Element | undefined {
	const [first] = elements(item.children);
	if (first?.tagName === 'input') return first;
	return first?.tagName === 'p' ? elements(first.children).slice(0, 1).find((part) => part.tagName === 'input') : undefined;
}

const TITLE_ATTRIBUTE = /(?:^|\s)(?:title|file(?:name)?)=(?:"(?!\s*")([^"]+)"|'(?!\s*')([^']+)'|([^\s"']\S*))/i;
const FILE_NAME = /^(?:\.{1,2}\/)*[\w@][\w@./-]*\.[A-Za-z0-9]+$/;

/** The file name behind a fence's language, by T3's rules. */
function fenceTitle(meta: unknown): string {
	if (typeof meta !== 'string') return '';
	const named = TITLE_ATTRIBUTE.exec(meta);
	return named?.[1] ?? named?.[2] ?? named?.[3] ?? meta.split(/\s+/).find((word) => FILE_NAME.test(word)) ?? '';
}

function codeBlock(pre: Element, key: string, indent: number): MarkdownBlock {
	const [inner] = elements(pre.children);
	const names = Array.isArray(inner?.properties.className) ? inner.properties.className : [];
	const language = names.map(String).find((name) => name.startsWith('language-'))?.slice('language-'.length) ?? 'text';
	const code = withoutFinalNewline(textOf(pre));
	return { ...EMPTY, key, kind: 'pre', indent, code, language, title: fenceTitle(inner?.properties.dataCodeMeta), codeRuns: [{ key: '0', text: code, color: '' }] };
}

function blocksOf(children: readonly ElementContent[], key: string, around: Around, out: MarkdownBlock[], from = 0): void {
	const { indent, quoted } = around;
	children.forEach((child, index) => {
		const at = `${key}.${from + index}`;
		if (child.type === 'text') {
			if (child.value.trim() !== '') out.push({ ...EMPTY, key: `${at}:p`, kind: quoted ? 'quote' : 'p', indent, runs: runsOf([child], at) });
			return;
		}
		if (child.type !== 'element') return;
		const tag = child.tagName;
		if (HEADINGS.has(tag)) out.push({ ...EMPTY, key: `${at}:${tag}`, kind: 'heading', indent, level: Number(tag.slice(1)), runs: runsOf(child.children, at) });
		else if (tag === 'p') out.push({ ...EMPTY, key: `${at}:p`, kind: quoted ? 'quote' : 'p', indent, runs: runsOf(child.children, at) });
		else if (tag === 'pre') out.push(codeBlock(child, `${at}:pre`, indent));
		else if (tag === 'hr') out.push({ ...EMPTY, key: `${at}:hr`, kind: 'hr', indent });
		else if (tag === 'blockquote') blocksOf(child.children, at, { ...around, quoted: true }, out);
		else if (tag === 'ul' || tag === 'ol') listBlocks(child, at, around, out);
		else if (tag === 'table') {
			const sections = elements(child.children);
			const rowsIn = (name: string) => sections.filter((part) => part.tagName === name).flatMap((part) => elements(part.children)).filter((row) => row.tagName === 'tr');
			const [head] = rowsIn('thead');
			out.push({
				...EMPTY,
				key: `${at}:table`,
				kind: 'table',
				indent,
				head: head ? cellsOf(head, `${at}.h`) : [],
				rows: rowsIn('tbody').map((row, position) => ({ key: `${at}.r${position}`, cells: cellsOf(row, `${at}.r${position}`) })),
			});
		} else if (BLOCK_TAGS.has(tag)) blocksOf(child.children, at, around, out);
		else out.push({ ...EMPTY, key: `${at}:p`, kind: quoted ? 'quote' : 'p', indent, runs: runsOf([child], at) });
	});
}

type Markdown = ReturnType<Pipeline['parse']>;
const isShown = (child: Root['children'][number]): child is ElementContent => child.type === 'element' || child.type === 'text';

function blocksIn(pipeline: Pipeline, tree: Markdown, source: string, from = 0): { readonly blocks: MarkdownBlock[]; readonly end: number } {
	const children = (pipeline.runSync(tree, source) as Root).children.filter(isShown);
	const blocks: MarkdownBlock[] = [];
	blocksOf(children, 'm', OUTSIDE, blocks, from);
	return { blocks, end: from + children.length };
}

export type MarkdownAuthor = keyof typeof pipelines;

/** A message's markdown, rendered by T3 Code's own pipeline into flat blocks. */
export function markdownBlocks(text: string, author: MarkdownAuthor = 'agent'): readonly MarkdownBlock[] {
	return blocksIn(pipelines[author], pipelines[author].parse(text), text).blocks;
}

const WHOLE_TEXT = new Set(['definition', 'footnoteDefinition', 'footnoteReference', 'html']);
const reachesFurther = (node: { type: string; children?: readonly { type: string }[] }): boolean => WHOLE_TEXT.has(node.type) || (node.children ?? []).some(reachesFurther);

interface Read {
	readonly text: string;
	readonly blocks: readonly MarkdownBlock[];
	/** The part before the last block, which more text cannot change; undefined once something in the text reaches across blocks. */
	readonly settled?: { readonly length: number; readonly next: number; readonly blocks: readonly MarkdownBlock[] };
}

const NOTHING = { length: 0, next: 0, blocks: [] };

/** Reads the messages of one thread. A message that grew is read from its last block on, any other only once. */
export function markdownReader(author: MarkdownAuthor = 'agent'): (key: string, text: string) => readonly MarkdownBlock[] {
	const reads = new Map<string, Read>();
	return (key, text) => {
		const last = reads.get(key);
		if (last?.text === text) return last.blocks;
		const next = readOn(author, text, last && text.startsWith(last.text) ? last : { text: '', blocks: [], settled: NOTHING });
		reads.set(key, next);
		return next.blocks;
	};
}

function readOn(author: MarkdownAuthor, text: string, { settled }: Read): Read {
	const pipeline = pipelines[author];
	if (!settled) return { text, blocks: markdownBlocks(text, author) };
	const rest = text.slice(settled.length);
	const tree = pipeline.parse(rest);
	if (reachesFurther(tree)) return { text, blocks: markdownBlocks(text, author) };
	// Until its first line ends, a block can still turn out to belong to the one before: "2" becomes "2.".
	const start = tree.children.slice(1).findLast((node) => rest.includes('\n', node.position?.start.offset))?.position?.start;
	const blocks = [...settled.blocks, ...blocksIn(pipeline, tree, rest, settled.next).blocks];
	if (start?.offset === undefined) return { text, blocks, settled };
	const length = start.offset - (start.column - 1);
	const before = rest.slice(0, length);
	const closed = blocksIn(pipeline, pipeline.parse(before), before, settled.next);
	// The HTML tree holds a line break between two blocks, and the keys count it.
	return { text, blocks, settled: { length: settled.length + length, next: closed.end + 1, blocks: [...settled.blocks, ...closed.blocks] } };
}
