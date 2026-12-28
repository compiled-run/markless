// Recount rewritten HTML so the router’s island element offsets stay aligned.
import { parseAst, type Plugin } from 'vite';
import type { MdxRoutePart as RouterMdxRoutePart } from '../../packages/router/src/vite/runtime/mdx-route.ts';
import * as core from '@markless/core';
import { frameCodeBlocks } from '../components/docs/snippet/torn-strip.ts';
import { countElements, disposeHighlighter, elementTags, highlightFences } from './highlight-code.ts';
import { closeSharedFencePool } from './fence-pool.ts';

type MdxRoutePart = RouterMdxRoutePart & { readonly html: string };

export const PARTS_LINE = /^const marklessMdxParts = (\[.*\]);$/m;
export const SOLO_HTML = /return \{ html: ("(?:[^"\\]|\\.)*") \};/;
const FENCE_MARKER = '<pre><code class=';
const HEADING_MARKER = '<h2';

type Heading = { readonly level: number; readonly id: string; readonly html: string };

// Inline code naming a function @markless/core exports gets the API highlighter; names the page made up stay plain.
const API_NAMES = new Set(Object.entries(core).filter(([name, value]) => typeof value === 'function' && /^[a-z]/.test(name)).map(([name]) => name));
const INLINE_CODE = /(<pre[^>]*>[\s\S]*?<\/pre>)|<code>([\s\S]*?)<\/code>/g;

export function markApiCode(html: string): string {
	return html.replace(INLINE_CODE, (whole, fence: string | undefined, inner: string | undefined) => {
		if (fence !== undefined || inner === undefined) return whole;
		const name = /^([A-Za-z_$][\w$]*)\s*(\(.*\))?$/.exec(inner.trim())?.[1];
		return name !== undefined && API_NAMES.has(name) ? `<code class="api">${inner}</code>` : whole;
	});
}

const HEADING = /<h([23])((?:\s[^>]*)?)>([\s\S]*?)<\/h\1>/g;

const TABLE = /<table>(\s*<thead>[\s\S]*?<\/thead>)([\s\S]*?)<\/table>/g;
const HEADER_CELL = /<th(?:\s[^>]*)?>([\s\S]*?)<\/th>/g;
const ROW = /<tr>([\s\S]*?)<\/tr>/g;
const BODY_CELL = /<td((?:\s[^>]*)?)>/g;

// A markdown table stacks its rows on a phone, so each body cell carries its column's header as a label.
export function stackTables(html: string): string {
	return html.replace(TABLE, (whole, head: string, body: string) => {
		const labels = [...head.matchAll(HEADER_CELL)].map((cell) =>
			cell[1].replace(/<[^>]+>/g, '').replace(/"/g, '&quot;').trim(),
		);
		if (labels.length < 2) return whole;
		const labelled = body.replace(ROW, (row, cells: string) => {
			let column = 0;
			return `<tr>${cells.replace(BODY_CELL, (cell, attributes: string) => `<td${attributes} data-label="${labels[column++] ?? ''}">`)}</tr>`;
		});
		return `<table data-stack>${head}${labelled}</table>`;
	});
}

export function slugify(text: string): string {
	return (
		text
			.toLowerCase()
			.replace(/&[^;\s]+;/g, ' ')
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'section'
	);
}

function collectHeadings(html: string, seen: Set<string>, out: Heading[]): string {
	return html.replace(HEADING, (whole, level: string, attributes: string, inner: string) => {
		if (/\sid=/.test(attributes)) return whole;
		const text = inner.replace(/<[^>]+>/g, '').trim();
		const base = slugify(text);
		let id = base;
		for (let n = 2; seen.has(id); n += 1) id = `${base}-${n}`;
		seen.add(id);
		out.push({ level: Number(level), id, html: inner });
		return `<h${level}${attributes} id="${id}">${inner}</h${level}>`;
	});
}

// public/outline.js saves the active heading id under this key + pathname.
export const OUTLINE_STORAGE_KEY = 'markless-outline:';

// Runs before first paint, so it must stay tiny, synchronous and free of `<` (the element counter reads raw HTML).
export const OUTLINE_RESTORE_SCRIPT =
	`(()=>{try{const n=document.currentScript.previousElementSibling,` +
	`t=performance.getEntriesByType("navigation")[0]?.type,` +
	`s=t=="reload"||t=="back_forward"?sessionStorage.getItem("${OUTLINE_STORAGE_KEY}"+location.pathname):null,` +
	`p=id=>id&&n.querySelector('a[href="#'+CSS.escape(id)+'"]'),` +
	`a=p(s)||p(decodeURIComponent(location.hash.slice(1)));` +
	`if(a){n.querySelector("[aria-current]")?.removeAttribute("aria-current");a.setAttribute("aria-current","location")}}catch{}})()`;

function outlineMarkup(headings: readonly Heading[]): string {
	if (headings.length < 2) return '';
	const items = headings
		.map(
			(heading, index) =>
				`<li class="on-this-page-item on-this-page-item-h${heading.level}" style="--outline-order:${index}">` +
				`<a class="on-this-page-link" href="#${heading.id}"${index === 0 ? ' aria-current="location"' : ''}>` +
				`<span class="on-this-page-label">${heading.html}</span></a></li>`,
		)
		.join('');
	return (
		'<markless-outline><nav class="on-this-page" aria-label="On this page">' +
		'<p class="on-this-page-title on-this-page-heading" aria-hidden="true">On this page</p>' +
		'<details class="on-this-page-fold"><summary class="on-this-page-title on-this-page-toggle">On this page</summary>' +
		`<ul class="on-this-page-list">${items}</ul></details></nav><script>${OUTLINE_RESTORE_SCRIPT}</script></markless-outline>`
	);
}

function spliceOutline(html: string, outline: string): string {
	const afterHeading = html.indexOf('</h1>');
	if (afterHeading < 0) return outline + html;
	const at = afterHeading + '</h1>'.length;
	return html.slice(0, at) + outline + html.slice(at);
}

function isMdxRoute(id: string): boolean {
	return id.split('?', 1)[0].endsWith('.mdx');
}

async function highlightParts(code: string, id: string): Promise<string> {
	const partsLine = PARTS_LINE.exec(code);
	if (!partsLine) return code;
	const parts = JSON.parse(partsLine[1]) as MdxRoutePart[];
	const rewrites = new Map<string, string>();
	const headings: Heading[] = [];
	const seen = new Set<string>();
	const highlighted: (Promise<string> | undefined)[] = [];
	let firstHtml = -1;
	for (const [index, part] of parts.entries()) {
		if (part.kind !== 'html') {
			highlighted.push(undefined);
			continue;
		}
		const counted = countElements(part.html);
		if (counted !== part.elementCount)
			throw new Error(
				`highlight-mdx: element counter disagrees with @markless/router for ${id} ` +
					`(counted ${counted}, part says ${part.elementCount}). Island offsets would move; refusing to rewrite.`,
			);
		if (firstHtml < 0 && part.html.trim() !== '') firstHtml = index;
		highlighted.push(highlightFences(part.html).then(frameCodeBlocks));
	}
	const rewritten = (await Promise.all(highlighted)).map((html) =>
		html === undefined ? undefined : collectHeadings(stackTables(markApiCode(html)), seen, headings),
	);
	const outline = outlineMarkup(headings);
	if (outline && firstHtml >= 0)
		rewritten[firstHtml] = spliceOutline(rewritten[firstHtml] ?? '', outline);
	const nextParts: MdxRoutePart[] = parts.map((part, index) => {
		const html = rewritten[index];
		if (part.kind !== 'html' || html === undefined || html === part.html) return part;
		if (rewrites.has(part.html))
			throw new Error(
				`highlight-mdx: two parts of ${id} carry the same HTML, so a rewrite of one ` +
					`would land on both. Refusing to rewrite.`,
			);
		rewrites.set(part.html, html);
		const tags = elementTags(html);
		return { ...part, html, elementCount: tags.length, elementTags: tags };
	});
	if (rewrites.size === 0) return code;
	let next = code.replace(
		partsLine[0],
		() => `const marklessMdxParts = ${JSON.stringify(nextParts)};`,
	);
	for (const [before, after] of rewrites)
		next = next.split(JSON.stringify(before)).join(JSON.stringify(after));
	return next;
}

type AstNode = { readonly type: string; readonly start: number; readonly end: number; readonly [key: string]: unknown };

function walk(node: unknown, visit: (node: AstNode) => void): void {
	if (Array.isArray(node)) {
		for (const item of node) walk(item, visit);
		return;
	}
	if (!node || typeof node !== 'object' || typeof (node as AstNode).type !== 'string') return;
	visit(node as AstNode);
	for (const value of Object.values(node)) if (value && typeof value === 'object') walk(value, visit);
}

function propertyValue(object: unknown, name: string): AstNode | undefined {
	if ((object as AstNode | undefined)?.type !== 'ObjectExpression') return undefined;
	for (const entry of (object as { properties: AstNode[] }).properties) {
		const key = entry.key as { name?: string; value?: unknown } | undefined;
		if (entry.type === 'Property' && !entry.computed && (key?.name ?? key?.value) === name)
			return entry.value as AstNode;
	}
	return undefined;
}

function stringLiteral(node: AstNode | undefined): (AstNode & { readonly value: string }) | undefined {
	return node?.type === 'Literal' && typeof node.value === 'string'
		? (node as AstNode & { readonly value: string })
		: undefined;
}

type ChildrenSite = {
	readonly literal: AstNode & { readonly value: string };
	readonly tags?: AstNode;
	readonly rendered: boolean;
};

// Markdown between a component's tags reaches it as a `children` prop, in the server render and in the render data alike.
function childrenSites(code: string): ChildrenSite[] {
	const sites: ChildrenSite[] = [];
	walk(parseAst(code), (node) => {
		if (node.type !== 'CallExpression') return;
		const callee = (node.callee as { name?: string }).name;
		const args = node.arguments as AstNode[];
		if (callee === 'renderMdxChild') {
			const literal = stringLiteral(propertyValue(args[2], 'children'));
			if (literal) sites.push({ literal, tags: propertyValue(args[3], 'childrenElementTags'), rendered: true });
		} else if (callee === 'createMdxRenderDataSurface' && args[1]?.type === 'ArrayExpression') {
			for (const child of args[1].elements as AstNode[]) {
				const literal = stringLiteral(propertyValue(propertyValue(child, 'props'), 'children'));
				if (literal) sites.push({ literal, rendered: false });
			}
		}
	});
	return sites;
}

async function highlightChildren(code: string, id: string): Promise<string> {
	const sites = childrenSites(code);
	const rewrites = new Map<string, Promise<string>>();
	for (const site of sites) {
		if (site.rendered) {
			const tags = site.tags?.type === 'ArrayExpression'
				? (site.tags.elements as AstNode[]).map((tag) => stringLiteral(tag)?.value)
				: [];
			const counted = elementTags(site.literal.value);
			if (tags.length !== counted.length || tags.some((tag, index) => tag !== counted[index]))
				throw new Error(
					`highlight-mdx: element counter disagrees with @markless/router for component children in ${id} ` +
						`(counted ${counted.length}, childrenElementTags says ${tags.length}). Island offsets would move; refusing to rewrite.`,
				);
		}
		if (!rewrites.has(site.literal.value))
			rewrites.set(
				site.literal.value,
				highlightFences(site.literal.value)
					.then(frameCodeBlocks)
					.then((html) => stackTables(markApiCode(html))),
			);
	}
	// All awaited at once: one at a time, a later failure has no handler yet and ends the dev server.
	const rewritten = new Map(
		await Promise.all([...rewrites].map(async ([before, after]) => [before, await after] as const)),
	);
	const splices: { start: number; end: number; text: string }[] = [];
	for (const site of sites) {
		const html = rewritten.get(site.literal.value)!;
		if (html === site.literal.value) continue;
		splices.push({ start: site.literal.start, end: site.literal.end, text: JSON.stringify(html) });
		if (!site.rendered) continue;
		if (site.tags?.type !== 'ArrayExpression')
			throw new Error(
				`highlight-mdx: component children in ${id} gained elements but carry no childrenElementTags to update. Refusing to rewrite.`,
			);
		splices.push({ start: site.tags.start, end: site.tags.end, text: JSON.stringify(elementTags(html)) });
	}
	let next = code;
	for (const splice of splices.sort((a, b) => b.start - a.start))
		next = next.slice(0, splice.start) + splice.text + next.slice(splice.end);
	return next;
}

async function highlightSoloHtml(code: string): Promise<string> {
	const solo = SOLO_HTML.exec(code);
	if (!solo) return code;
	const headings: Heading[] = [];
	const body = collectHeadings(
		stackTables(markApiCode(frameCodeBlocks(await highlightFences(JSON.parse(solo[1]) as string)))),
		new Set<string>(),
		headings,
	);
	const html = spliceOutline(body, outlineMarkup(headings));
	return code.replace(solo[0], () => `return { html: ${JSON.stringify(html)} };`);
}

export function highlightMdx(): Plugin {
	return {
		name: 'compiled-website:highlight-mdx',
		// Vite runs this when a build finishes and when a dev server closes.
		closeBundle: async () => {
			await Promise.all([closeSharedFencePool(), disposeHighlighter()]);
		},
		transform: {
			filter: { id: /\.mdx(?:$|\?)/ },
			async handler(code: string, id: string) {
				if (!isMdxRoute(id)) return;
				const fenced = code.includes(FENCE_MARKER);
				if (!fenced && !code.includes(HEADING_MARKER) && !code.includes('<code>')) return;
				const known = PARTS_LINE.test(code) || SOLO_HTML.test(code);
				if (fenced && !known)
					throw new Error(
						`highlight-mdx: ${id} carries a code fence but neither emit shape this plugin knows. ` +
							'The @markless/router MDX emit changed; update tooling/highlight-mdx.ts before shipping.',
					);
				if (!known) return;
				const next = PARTS_LINE.test(code)
					? await highlightParts(await highlightChildren(code, id), id)
					: await highlightSoloHtml(code);
				return next === code ? undefined : { code: next, map: null };
			},
		},
	};
}
