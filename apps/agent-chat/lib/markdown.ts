import { CHAT_MARKDOWN_REHYPE_PLUGINS, CHAT_MARKDOWN_REMARK_PLUGINS } from '@t3tools/shared/markdownPipeline';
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
}

/**
 * One block of an assistant message, flat: the timeline draws blocks and runs with plain elements, so a reply that streams
 * only adds, drops or rewrites rows. Lists keep their depth and number; a table keeps its cells as runs.
 */
export interface MarkdownBlock {
	readonly key: string;
	readonly kind: 'p' | 'heading' | 'li' | 'quote' | 'pre' | 'hr' | 'table';
	readonly level: number;
	readonly marker: string;
	readonly runs: readonly MarkdownRun[];
	readonly code: string;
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
const pipeline = unified().use(remarkParse).use(CHAT_MARKDOWN_REMARK_PLUGINS).use(remarkRehype).use(CHAT_MARKDOWN_REHYPE_PLUGINS);

interface Style {
	readonly bold: boolean;
	readonly italic: boolean;
	readonly struck: boolean;
	readonly code: boolean;
	readonly href: string;
}

const PLAIN: Style = { bold: false, italic: false, struck: false, code: false, href: '' };
const elements = (children: readonly ElementContent[]): Element[] => children.filter((child): child is Element => child.type === 'element');

function textOf(node: ElementContent): string {
	if (node.type === 'text') return node.value;
	if (node.type !== 'element') return '';
	return node.children.map(textOf).join('');
}

function runsOf(children: readonly ElementContent[], key: string, style: Style = PLAIN, out: MarkdownRun[] = []): MarkdownRun[] {
	for (const child of children) {
		if (child.type === 'text') {
			if (child.value !== '') out.push({ key: `${key}.${out.length}`, text: child.value, ...style });
			continue;
		}
		if (child.type !== 'element') continue;
		const tag = child.tagName;
		if (tag === 'br') out.push({ key: `${key}.${out.length}`, text: '\n', ...style });
		else if (tag === 'input') out.push({ key: `${key}.${out.length}`, text: child.properties.checked === true ? '☑ ' : '☐ ', ...style });
		else
			runsOf(child.children, key, {
				bold: style.bold || tag === 'strong' || tag === 'b',
				italic: style.italic || tag === 'em' || tag === 'i',
				struck: style.struck || tag === 'del' || tag === 's',
				code: style.code || tag === 'code',
				href: tag === 'a' && typeof child.properties.href === 'string' ? child.properties.href : style.href,
			}, out);
	}
	return out;
}

const EMPTY = { level: 0, marker: '', runs: [], code: '', head: [], rows: [] } as const;
const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const withoutFinalNewline = (code: string): string => (code.endsWith('\n') ? code.slice(0, -1) : code);
const BLOCK_TAGS = new Set(['p', 'ul', 'ol', 'pre', 'blockquote', 'table', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div', 'section']);

function cellsOf(row: Element, key: string): MarkdownCell[] {
	return elements(row.children)
		.filter((cell) => cell.tagName === 'th' || cell.tagName === 'td')
		.map((cell, index) => ({ key: `${key}.${index}`, runs: runsOf(cell.children, `${key}.${index}`) }));
}

function blocksOf(children: readonly ElementContent[], key: string, depth: number, quoted: boolean, out: MarkdownBlock[]): void {
	children.forEach((child, index) => {
		const at = `${key}.${index}`;
		if (child.type === 'text') {
			if (child.value.trim() !== '') out.push({ ...EMPTY, key: `${at}:p`, kind: quoted ? 'quote' : 'p', runs: runsOf([child], at) });
			return;
		}
		if (child.type !== 'element') return;
		const tag = child.tagName;
		if (HEADINGS.has(tag)) out.push({ ...EMPTY, key: `${at}:${tag}`, kind: 'heading', level: Number(tag.slice(1)), runs: runsOf(child.children, at) });
		else if (tag === 'p') out.push({ ...EMPTY, key: `${at}:p`, kind: quoted ? 'quote' : 'p', runs: runsOf(child.children, at) });
		else if (tag === 'pre') out.push({ ...EMPTY, key: `${at}:pre`, kind: 'pre', code: withoutFinalNewline(textOf(child)) });
		else if (tag === 'hr') out.push({ ...EMPTY, key: `${at}:hr`, kind: 'hr' });
		else if (tag === 'blockquote') blocksOf(child.children, at, depth, true, out);
		else if (tag === 'ul' || tag === 'ol') {
			const start = typeof child.properties.start === 'number' ? child.properties.start : 1;
			elements(child.children)
				.filter((item) => item.tagName === 'li')
				.forEach((item, position) => {
					const itemKey = `${at}.${position}`;
					const inline = item.children.filter((part) => part.type !== 'element' || !BLOCK_TAGS.has(part.tagName));
					const paragraphs = elements(item.children).filter((part) => part.tagName === 'p');
					const runs = runsOf(inline.some((part) => textOf(part).trim() !== '') ? inline : paragraphs.flatMap((part) => part.children), itemKey);
					out.push({ ...EMPTY, key: `${itemKey}:li`, kind: 'li', level: depth, marker: tag === 'ol' ? `${start + position}.` : '•', runs });
					const nested = elements(item.children).filter((part) => part.tagName !== 'p' && BLOCK_TAGS.has(part.tagName));
					blocksOf(nested, itemKey, depth + 1, quoted, out);
				});
		} else if (tag === 'table') {
			const sections = elements(child.children);
			const rowsIn = (name: string) => sections.filter((part) => part.tagName === name).flatMap((part) => elements(part.children)).filter((row) => row.tagName === 'tr');
			const [head] = rowsIn('thead');
			out.push({
				...EMPTY,
				key: `${at}:table`,
				kind: 'table',
				head: head ? cellsOf(head, `${at}.h`) : [],
				rows: rowsIn('tbody').map((row, position) => ({ key: `${at}.r${position}`, cells: cellsOf(row, `${at}.r${position}`) })),
			});
		} else if (BLOCK_TAGS.has(tag)) blocksOf(child.children, at, depth, quoted, out);
		else out.push({ ...EMPTY, key: `${at}:p`, kind: quoted ? 'quote' : 'p', runs: runsOf([child], at) });
	});
}

/** An assistant message's markdown, rendered by T3 Code's own pipeline into flat blocks. */
export function markdownBlocks(text: string): readonly MarkdownBlock[] {
	const tree = pipeline.runSync(pipeline.parse(text)) as Root;
	const out: MarkdownBlock[] = [];
	blocksOf(tree.children.filter((child): child is ElementContent => child.type === 'element' || child.type === 'text'), 'm', 0, false, out);
	return out;
}
