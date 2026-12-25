// Explains the first TSRX construct named in each section of an .mdx page, reading inline code from the MDX tree.
import { tokenHover } from './highlight-code.ts';
import { constructInProse } from './tsrx-docs.ts';
import { siteOrigin } from '../nav.ts';

type Node = {
	type: string;
	tagName?: string;
	name?: string | null;
	value?: unknown;
	properties?: Record<string, unknown>;
	children?: Node[];
	position?: { start: { offset: number }; end: { offset: number } };
};

const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const OPAQUE = new Set(['pre', 'a', 'code']);
const MDX_SPECIAL = new Set(['&', '<', '>', '"', '{', '}', '*', '_', '[', ']', '\\', '`', '~']);

/** Plain text as MDX that reads back as the same characters, in text or in a quoted attribute. */
function mdxText(text: string): string {
	return Array.from(text, (char) => (MDX_SPECIAL.has(char) ? `&#${char.codePointAt(0)};` : char)).join('');
}

function tagOf(node: Node): string | undefined {
	if (node.type === 'element') return node.tagName;
	if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') return node.name ?? undefined;
	return undefined;
}

function chipText(node: Node): string | undefined {
	const [only] = node.children ?? [];
	return node.children?.length === 1 && only?.type === 'text' && typeof only.value === 'string' ? only.value : undefined;
}

const SITE_HOST = new URL(siteOrigin).host;

/** A markdown link that leaves the site, as the same link opening in a new tab; undefined for any other node. */
function outsideLink(node: Node, code: readonly string[]): { start: number; end: number; text: string } | undefined {
	const href = node.properties?.href;
	const children = node.children ?? [];
	if (node.type !== 'element' || node.tagName !== 'a' || typeof href !== 'string' || !node.position) return undefined;
	if (!URL.canParse(href) || !['http:', 'https:'].includes(new URL(href).protocol) || new URL(href).host === SITE_HOST) return undefined;
	const first = children[0]?.position;
	const last = children.at(-1)?.position;
	if (!first || !last) return undefined;
	const inner = code.slice(first.start.offset, last.end.offset).join('');
	return {
		start: node.position.start.offset,
		end: node.position.end.offset,
		text: `<a href="${mdxText(href)}" target="_blank" rel="noopener">${inner}</a>`,
	};
}

/** Source edits that wrap the first explained construct per section in the code blocks' hover markup, and open outside links in a new tab. */
export function syntaxTipEdits(tree: Node, code: readonly string[] = []): { start: number; end: number; text: string }[] {
	const edits: { start: number; end: number; text: string }[] = [];
	let seen = new Set<string>();
	const visit = (node: Node) => {
		const tag = tagOf(node);
		if (tag !== undefined && HEADINGS.has(tag)) {
			seen = new Set();
			return;
		}
		if (node.type === 'element' && tag === 'code' && node.position) {
			const text = chipText(node);
			const token = text === undefined ? undefined : constructInProse(text);
			if (text === undefined || token === undefined || seen.has(token)) return;
			const markup = tokenHover(token, `<code>${mdxText(text)}</code>`, mdxText);
			if (markup === undefined) return;
			seen.add(token);
			edits.push({ start: node.position.start.offset, end: node.position.end.offset, text: markup });
			return;
		}
		const link = outsideLink(node, code);
		if (link) return void edits.push(link);
		if (tag !== undefined && OPAQUE.has(tag)) return;
		for (const child of node.children ?? []) visit(child);
	};
	visit(tree);
	return edits;
}

/** `code` with its explained constructs wrapped; `mdxToHast` is the router's own MDX parser. */
export function addSyntaxTips(code: string, mdxToHast: (source: string) => unknown): string {
	let tree: Node;
	try {
		tree = mdxToHast(code) as Node;
	} catch {
		return code;
	}
	const points = Array.from(code);
	const edits = syntaxTipEdits(tree, points);
	if (edits.length === 0) return code;
	for (const edit of edits.sort((a, b) => b.start - a.start))
		points.splice(edit.start, edit.end - edit.start, ...Array.from(edit.text));
	return points.join('');
}
