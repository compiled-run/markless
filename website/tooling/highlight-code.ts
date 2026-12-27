import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHighlighter, type LanguageRegistration, type HighlighterGeneric } from 'shiki';
import { liveInk } from '../components/docs/card-ink-picks.ts';
import { docForToken, knownTokens, tooltipLabel, tooltipTitle } from './tsui-docs.ts';
import {
	createQuickInfoService,
	hasQuickInfo,
	type QuickInfo,
	type QuickInfoService,
} from './twoslash-quickinfo.ts';
import { sharedFencePool } from './fence-pool.ts';
import { DARK_THEME, LIGHT_THEME, NO_TIME_LIMIT, siteDarkTheme, useSiteSurface } from './shiki-surface.ts';

/** Fence language -> the language shiki is asked for. */
const FENCE_ALIASES: Readonly<Record<string, string>> = {
	bash: 'shellscript',
	js: 'javascript',
	jsx: 'jsx',
	mjs: 'javascript',
	sh: 'shellscript',
	shell: 'shellscript',
	ts: 'typescript',
	zsh: 'shellscript',
};

/** Read by `getHighlighter` from disk rather than imported, so the fence cache lists it by hand. */
export const TSUI_GRAMMAR_URL = new URL('./tsui.tmLanguage.json', import.meta.url);

let highlighterPromise: Promise<HighlighterGeneric<string, string>> | undefined;
let quickInfoService: QuickInfoService | undefined;

/** Built on the first fence that could use it: standing up the program costs a moment. */
function quickInfo(): QuickInfoService {
	quickInfoService ??= createQuickInfoService();
	return quickInfoService;
}

export function getHighlighter(): Promise<HighlighterGeneric<string, string>> {
	highlighterPromise ??= (async () => {
		const grammar = JSON.parse(
			await readFile(fileURLToPath(TSUI_GRAMMAR_URL), 'utf8'),
		) as LanguageRegistration;
		return createHighlighter({
			themes: [LIGHT_THEME, siteDarkTheme],
			langs: [
				'javascript',
				'typescript',
				'jsx',
				'tsx',
				'css',
				'html',
				'json',
				'shellscript',
				'markdown',
				'mdx',
				{ ...grammar, embeddedLangs: ['jsx', 'tsx', 'css'], name: 'tsui' },
			],
		}) as Promise<HighlighterGeneric<string, string>>;
	})();
	return highlighterPromise;
}

/** Its compiled patterns live in WebAssembly memory shared by the whole process, which only `dispose` gives back. */
export async function disposeHighlighter(): Promise<void> {
	const made = highlighterPromise;
	highlighterPromise = undefined;
	(await made)?.dispose();
}

/** Every `<pre><code class="language-x">` block in one chunk of static HTML. */
const FENCE = /<pre><code class="language-([\w+#-]+)">([\s\S]*?)<\/code><\/pre>/g;

/**
 * Counts elements the way the router's MDX plugin counts them: one per element,
 * descendants included. The router uses that number to work out where the
 * islands on the page start, so it has to stay exact.
 */
export function countElements(html: string): number {
	return elementTags(html).length;
}

export function elementTags(html: string): string[] {
	return [...html.matchAll(/<([a-zA-Z][^\s/>]*)/g)].map((match) => match[1]);
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
	amp: '&',
	apos: "'",
	gt: '>',
	lt: '<',
	nbsp: '\u00a0',
	quot: '"',
};

function decodeEntities(text: string): string {
	return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, body: string) => {
		if (body.startsWith('#x') || body.startsWith('#X'))
			return String.fromCodePoint(Number.parseInt(body.slice(2), 16));
		if (body.startsWith('#')) return String.fromCodePoint(Number.parseInt(body.slice(1), 10));
		return NAMED_ENTITIES[body.toLowerCase()] ?? match;
	});
}

function escapeAttribute(text: string): string {
	return text
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

function escapeText(text: string): string {
	return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

/**
 * The site's one hover shape: `data-doc-title` is the line shown first,
 * `data-doc` the sentence under it, and the inline `.tsui-tip` is what a reader
 * without a pointer sees. A token with no sentence gets a title-only tip rather
 * than an empty padded strip. `titleHtml` is the title as markup, already escaped.
 */
function hoverMarkup(
	rendered: string,
	title: string,
	titleHtml: string,
	doc: string,
	label: string,
	escape: (text: string) => string = escapeText,
	ink?: string,
): string {
	const attribute = escape === escapeText ? escapeAttribute : escape;
	return [
		'<span class="tsui-hover" tabindex="0" role="img"',
		` aria-label="${attribute(label)}"`,
		` data-doc-title="${attribute(title)}" data-doc="${attribute(doc)}">`,
		rendered,
		ink ? `<span class="tsui-tip" aria-hidden="true" data-ink="${ink}">` : '<span class="tsui-tip" aria-hidden="true">',
		`<span class="tsui-tip-title">${titleHtml}</span>`,
		`<span class="tsui-tip-body">${docHtml(doc, escape)}</span>`,
		'</span></span>',
	].join('');
}

/** A doc sentence as markup: its backticked names in the code face. */
function docHtml(doc: string, escape: (text: string) => string = escapeText): string {
	return doc
		.split('`')
		.map((piece, index) => (index % 2 === 1 ? `<span class="tsui-tip-code">${escape(piece)}</span>` : escape(piece)))
		.join('');
}

/**
 * The explained-token markup around `rendered`, or undefined when `tsui-docs.ts` has no doc for `token`.
 * `escape` turns plain text into text safe where the markup lands: HTML for fences, MDX for prose.
 */
export function tokenHover(
	token: string,
	rendered: string,
	escape: (text: string) => string = escapeText,
): string | undefined {
	const doc = docForToken(token);
	if (!doc) return undefined;
	const title = tooltipTitle(token, doc);
	const titleHtml = `<span class="tsui-tip-code">${escape(token)}</span>${escape(title.slice(token.length))}`;
	return hoverMarkup(rendered, title, titleHtml, doc.doc, tooltipLabel(token, doc), escape, liveInk(token));
}

function hoverSpan(token: string, rendered: string): string {
	return tokenHover(token, rendered) ?? rendered;
}

/** Alternation of every documented token, longest first, ready to embed in a regex. */
const TOKEN_PATTERN = knownTokens()
	.map((token) => token.replace(/[.*+?^${}()|[\]\\{]/g, '\\$&'))
	.join('|');

/**
 * Wraps the TSUI tokens shiki produced in `.tsui-hover` spans. A token only
 * qualifies when it is the entire text of one shiki span, so a word that merely
 * appears inside a longer run of code is left alone.
 */
export function addTsuiHovers(html: string): string {
	// `@else if` is scoped as two adjacent spans with identical styling. Fuse
	// them so the hover target is the whole phrase rather than half of it.
	const fused = html.replace(
		/(<span style="([^"]*)">)([ \t]*)@else<\/span><span style="\2">([ \t]*)(if\b)/g,
		(_match, open: string, _style: string, lead: string, gap: string, ifWord: string) =>
			`${open}${lead}${hoverSpan('@else if', `@else${gap}${ifWord}`)}`,
	);
	return fused.replace(
		new RegExp(
			`(<span style="[^"]*">)([ \\t]*)(${TOKEN_PATTERN}|on[A-Z][A-Za-z]*)(</span>)`,
			'g',
		),
		(match, open: string, lead: string, token: string, close: string) => {
			const rendered = hoverSpan(token, escapeText(token));
			return rendered === escapeText(token) ? match : `${open}${lead}${rendered}${close}`;
		},
	);
}

/** Text runs and tags, in the order shiki wrote them. */
const HTML_PIECE = /<[^>]*>|[^<]+/g;

/** A hover target has to be one whole word: a run of code, never part of one. */
const WHOLE_TOKEN = /^[\w$.]+$/;

/**
 * Wraps every shiki span whose text is one identifier the type checker resolved.
 * The span's text is matched against the fence source by walking the rendered
 * HTML and counting decoded text, which is exact because shiki emits the code
 * verbatim; a span holding anything but one bare word is left alone, as is any
 * token `tsui-docs.ts` already explains — those keep the hand-written prose and
 * are wrapped afterwards by `addTsuiHovers`.
 *
 * For a span like `accordion.root`, the hover shows the type of the part the
 * span ends on, which is what an editor shows with the caret on `root`.
 */
export function addQuickInfoHovers(
	html: string,
	code: string,
	infos: readonly QuickInfo[],
	paint: (signature: string) => string = escapeText,
): string {
	if (infos.length === 0) return html;
	const byEnd = new Map<number, QuickInfo>();
	for (const info of infos) {
		const end = info.start + info.length;
		const held = byEnd.get(end);
		if (!held || held.length > info.length) byEnd.set(end, info);
	}

	let out = '';
	let offset = 0;
	let open: string | undefined;
	let buffer = '';
	let bufferStart = 0;
	const close = (): string => {
		const text = decodeEntities(buffer);
		const token = text.trim();
		const lead = text.length - text.trimStart().length;
		const plain = `${open}${buffer}</span>`;
		if (!WHOLE_TOKEN.test(token) || docForToken(token)) return plain;
		const start = bufferStart + lead;
		const info = byEnd.get(start + token.length);
		if (!info || info.start < start) return plain;
		const title = info.kind ? `${info.signature} · ${info.kind}` : info.signature;
		const wrapped = hoverMarkup(
			escapeText(token),
			title,
			info.kind
				? `<span class="tsui-tip-code">${escapeText(info.signature)}</span>${escapeText(` · ${info.kind}`)}`
				: paint(info.signature),
			info.doc,
			info.doc ? `${title}. ${info.doc.replaceAll('`', '')}` : title,
		);
		return `${open}${buffer.slice(0, lead)}${wrapped}${buffer.slice(lead + token.length)}</span>`;
	};

	for (const piece of html.match(HTML_PIECE) ?? []) {
		if (!piece.startsWith('<')) {
			if (open === undefined) out += piece;
			else buffer += piece;
			offset += decodeEntities(piece).length;
			continue;
		}
		if (open === undefined) {
			if (piece.startsWith('<span style="')) {
				open = piece;
				buffer = '';
				bufferStart = offset;
			} else out += piece;
		} else if (piece === '</span>') {
			out += close();
			open = undefined;
		} else {
			// A tag inside the span means it is no longer one bare word; hand it back.
			out += `${open}${buffer}${piece}`;
			open = undefined;
		}
	}
	return open === undefined ? out : `${out}${open}${buffer}`;
}

/**
 * Colours a hover's signature line the way the fence around it is coloured.
 * Each piece carries a class before its style, so neither hover pass mistakes
 * the tip's code for the fence's own.
 */
export function signaturePainter(
	highlighter: HighlighterGeneric<string, string>,
): (signature: string) => string {
	const light = highlighter.getTheme(LIGHT_THEME).fg;
	const dark = highlighter.getTheme(DARK_THEME).fg;
	return (signature) => {
		const html = useSiteSurface(
			highlighter.codeToHtml(signature, {
				lang: 'typescript',
				themes: { light: LIGHT_THEME, dark: DARK_THEME },
				...NO_TIME_LIMIT,
				defaultColor: 'light',
			}),
			light,
			dark,
		);
		const line = /<code><span class="line">([\s\S]*)<\/span><\/code>/.exec(html)?.[1];
		return line === undefined
			? escapeText(signature)
			: line.replaceAll('<span style="', '<span class="tsui-tip-code" style="');
	};
}

/** Renders one fence's code, or undefined when shiki does not know its language. */
export type FenceRenderer = (code: string, fenceLanguage: string) => Promise<string | undefined>;

/**
 * Replaces every fenced block in one static-HTML chunk with what `render` makes of it.
 * Fences `render` declines are left exactly as the MDX plugin wrote them.
 */
export async function replaceFences(html: string, render: FenceRenderer): Promise<string> {
	FENCE.lastIndex = 0;
	const fences = [...html.matchAll(FENCE)];
	if (fences.length === 0) return html;
	const rendered = await Promise.all(
		fences.map((fence) => render(decodeEntities(fence[2]!).replace(/\n+$/, ''), fence[1]!)),
	);
	let out = '';
	let cursor = 0;
	for (const [index, fence] of fences.entries()) {
		out += html.slice(cursor, fence.index) + (rendered[index] ?? fence[0]);
		cursor = fence.index + fence[0].length;
	}
	return out + html.slice(cursor);
}

/** One fence through shiki and the type checker, on the calling thread. */
export async function renderFence(
	code: string,
	fenceLanguage: string,
): Promise<string | undefined> {
	const highlighter = await getHighlighter();
	const language = FENCE_ALIASES[fenceLanguage] ?? fenceLanguage;
	if (!highlighter.getLoadedLanguages().includes(language)) return undefined;
	const rendered = highlighter.codeToHtml(code, {
		lang: language,
		themes: { light: LIGHT_THEME, dark: DARK_THEME },
		...NO_TIME_LIMIT,
		// The light colour stays the span's `color`, so the light output is the
		// single-theme output with one extra custom property beside it.
		defaultColor: 'light',
	});
	// Real types first: the quick-info pass reads the rendered code by counting
	// characters, and the tooltip text `addTsuiHovers` injects is not code.
	const typed = addQuickInfoHovers(
		useSiteSurface(
			rendered,
			highlighter.getTheme(LIGHT_THEME).fg,
			highlighter.getTheme(DARK_THEME).fg,
		),
		code,
		hasQuickInfo(fenceLanguage) ? await quickInfo().queryFence(code, fenceLanguage) : [],
		signaturePainter(highlighter),
	);
	return addTsuiHovers(typed).replace(
		'<pre class="shiki',
		`<pre data-lang="${fenceLanguage}" class="shiki`,
	);
}

/** Every fence highlighted on this thread; the build uses `highlightFences` instead. */
export function highlightFencesInProcess(html: string): Promise<string> {
	return replaceFences(html, renderFence);
}

/**
 * Replaces every fenced block in one static-HTML chunk. Fences whose language
 * shiki does not know are left exactly as the MDX plugin wrote them. The work
 * runs on worker threads, behind a disk cache, so the build's main thread keeps going.
 */
export function highlightFences(html: string): Promise<string> {
	return replaceFences(html, sharedFencePool().render);
}
