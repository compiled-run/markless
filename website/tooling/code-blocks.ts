// `<Code>` around titled code fences in an .mdx page becomes one generated module per
// block: the starter files written beside it, so the site's own build renders the
// starter as the Result pane's first paint, and a `<Code>` the starter is projected into.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildRouteManifestFromFileIds, matchRouteManifest, requestFileRoute } from '@markless/router';
import type { Plugin } from 'vite';
import { editorText } from '../components/docs/code/editor.ts';
import type { CodeDiagnostic } from '../components/docs/code/protocol.ts';
import { lowerRouteAnchors } from '../components/docs/code/route-anchors.ts';
import { createCookieJar, here, requestFiles, responseText, visit, type LoadFile } from '../components/docs/code/routed-requests.ts';
import { siteOrigin } from '../nav.ts';
import { PAGES_DIR, shippedPages } from './docs-pages.ts';
import { is } from '@markless/yuku/yuku/utils';
import { parseSource } from '../../packages/router/src/vite/tsrx-ast.ts';
import { inkSheet } from '../components/docs/code/ink-palette.ts';
import { foldRuns, type PaintedRun } from './shiki-surface.ts';
import { ColourTable, DocRegistry, highlightHtml, paneLines } from './ui-code-runs.ts';

export const CODE_GENERATED_DIR = 'components/docs/code/generated';
const CODE_COMPONENT = 'components/docs/code.tsui';
/** The in-page frame of a routed block's starter, beside `CODE_COMPONENT`. */
const ROUTED_STAGE = 'code/routed-stage.tsui';
const FIRST_PRESS = 'code/first-press.tsui';
const STARTER_HTTP = 'code/starter-http.ts';
// A `payload` attribute as written, bare or `={true}`.
const PAYLOAD = /(?:^|\s)payload(?:=\{true\})?(?=\s|$)/;
export const PAGE_STYLE_SOURCE = fileURLToPath(new URL('../components/docs/code/style.css', import.meta.url));
/** The tab every block without a `.css` fence of its own shows the result's stylesheet in. */
export const PAGE_STYLE = 'style.css';
const SCOPED_PAGE_STYLE = 'page-style.css';

// Attribute values may hold `>` (a note can show markup), so quoted and braced values are matched whole;
// a braced value may nest one level of braces, and strings inside it may hold any brace.
const STRING = String.raw`"[^"]*"|'[^']*'|\`[^\`]*\``;
const FLAT = String.raw`\{(?:[^{}"'\`]|${STRING})*\}`;
const BRACED = String.raw`\{(?:[^{}"'\`]|${STRING}|${FLAT})*\}`;
const OPEN = new RegExp(
	String.raw`^<Code((?:\s+[A-Za-z][\w-]*(?:=(?:"[^"]*"|'[^']*'|${BRACED}))?)*)\s*>$`,
);
const CLOSE = /^<\/Code>$/;
const FENCE = /^(`{3,})([\w-]*)(.*)$/;
const TITLE = /\btitle="([^"]+)"/;
// A build warning a sample raises on purpose, as `allow="<line> <CODE>: <reason>"` on its fence.
const ALLOW = /\ballow="([^"]*)"/g;
const ALLOWED = /^(\d+) ([A-Z0-9_]+): (\S.*)$/;
const ENTRY = /(?:^|\s+)entry="([^"]*)"/;
const ADDRESS = /(?:^|\s+)address="([^"]*)"/;
const MODULE_NAME = 'block.tsui';
// The site's router reads any path with a `pages/` folder as a route of the site itself.
const PAGES_ON_DISK = '_pages/';

/** Where a block file is written beside its generated module: a `pages/` tab goes under `_pages/`, its depth unchanged. */
export function fileOnDisk(name: string): string {
	return name.startsWith('pages/') ? `${PAGES_ON_DISK}${name.slice('pages/'.length)}` : name;
}

/** The generated sheet beside a sample's `name.css` that shows its ink drawings in a fixed palette. */
export function inkSheetName(cssName: string): string {
	return `${cssName.slice(0, -'.css'.length)}.ink.css`;
}
const FILE_NAME = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(tsui|ts|css)$/;
// A file in a folder, as an app's pages/fighters/[name].tsui or api/scores.post.ts; the router decides what each one answers.
const FOLDER_FILE = /^(?:[A-Za-z0-9_$.[\]-]+\/)+[A-Za-z0-9_$.[\]-]+\.(tsui|ts|css)$/;
const LANGUAGES: Readonly<Record<string, string>> = { tsui: 'tsui', ts: 'ts', css: 'css' };

export type CodeBlockFile = {
	readonly name: string;
	readonly code: string;
	/** Warnings this file raises on purpose: the site's build reads each as a `markless-allow` on its line, which the tab never shows. */
	readonly allow?: readonly { readonly line: number; readonly code: string; readonly reason: string }[];
};

export type CodeBlock = {
	/** The `<Code ...>` attributes, passed on to the component as written. */
	readonly attributes: string;
	/** The `.tsui` file the Result pane runs: `entry="..."` if given, else the first `.tsui` fence. */
	readonly entry: string;
	readonly files: readonly CodeBlockFile[];
	/** 0-based lines of the block's `<Code>` and `</Code>` in the page. */
	readonly startLine: number;
	readonly endLine: number;
	/** `PAGE_STYLE` is the site's shared sheet, applied to the result as its page's own stylesheet. */
	readonly pageStyle?: boolean;
	/** Set when the block has `pages/` or `api/` files: the address the result opens at and the page the router picks for it. */
	readonly route?: CodeBlockRoute;
	/** The starter files as the site's build reads them: a routed block's links to its own pages lowered against its own pages/. */
	readonly starters?: readonly CodeBlockFile[];
	/** What the router refused in this block; the block shows them instead of a starter, and the rest of the page renders. */
	readonly problems?: readonly CodeDiagnostic[];
};

export type CodeBlockRoute = {
	readonly address: string;
	readonly params: Readonly<Record<string, string>>;
	readonly status: number;
	/** For a block with middleware/ files: what its middleware stored for a first visit, which the page reads as `http.locals`. */
	readonly locals?: Readonly<Record<string, unknown>>;
	/** For a block whose middleware answered a first visit itself: that answer as the frame shows it, in place of a page. */
	readonly answer?: string;
};

/** One coloured run of highlighted code, shiki's colour pair as an inline style, after `lead`: the plain-coloured text before it, drawn as bare text. */
export type CodeRun = { readonly id: string; readonly lead?: string; readonly text: string; readonly style: string };
/** `tail` is the plain-coloured text after the line's last coloured run. */
export type CodeLine = { readonly id: string; readonly runs: readonly CodeRun[]; readonly tail?: string };
export type CodePane = {
	readonly name: string;
	/** The folders with their last slash, the file name before its extension, and the extension with its dot, for the tab label. */
	readonly dir: string;
	readonly stem: string;
	readonly ext: string;
	/** The tab's value: `FIRST_TAB` for the first pane, else the file name. */
	readonly tab: string;
	/** The file as its textarea holds it. */
	readonly code: string;
	readonly lines: readonly CodeLine[];
};

/** code.tsui opens on this literal: tabs resume only from an arrival value the compiler can see. */
export const FIRST_TAB = 'first';

function fail(file: string, line: number, message: string): never {
	throw new Error(`code-blocks: ${file}:${line + 1}: ${message}`);
}

/** The address as the page's `url` prop reads it in the starter: the published site's origin, where the frame has the page's own. */
export function starterUrl(address: string): URL {
	return new URL(address, siteOrigin);
}

type Opened =
	| { readonly route: CodeBlockRoute; readonly entry: string; readonly starters: readonly CodeBlockFile[] }
	| { readonly route: CodeBlockRoute; readonly problems: readonly CodeDiagnostic[] };

/**
 * For a block with `pages/` or `api/` files, the page the router opens `address` (default `/`) with, by the router's own file rules,
 * matched on the address's path as the frame matches it. What the router refuses is the block's own problem, never the page's.
 */
export function routeOpened(
	files: readonly CodeBlockFile[],
	address: string | undefined,
	refuse: (message: string) => never,
): Opened | undefined {
	const names = files.map((file) => file.name);
	const opens = address ?? '/';
	const problem = (message: string, file = `<Code address="${opens}">`): Opened => ({
		route: { address: opens, params: {}, status: 200 },
		problems: [{ file, line: 0, column: 0, message }],
	});
	let manifest: ReturnType<typeof buildRouteManifestFromFileIds>;
	try {
		manifest = buildRouteManifestFromFileIds(names);
	} catch (error) {
		return problem(error instanceof Error ? error.message : String(error), '');
	}
	const endpoints = names.some((name) => requestFileRoute(name).kind === 'api');
	if (manifest.routes.length === 0 && manifest.statusPages.notFound === undefined && !endpoints) {
		if (address !== undefined) refuse('address= needs pages/ files in the <Code>.');
		return undefined;
	}
	const match = matchRouteManifest(starterUrl(opens).pathname, manifest);
	const page = match?.route.file ?? manifest.statusPages.notFound;
	if (!page) return problem(`No pages/ file answers the address "${opens}", and there is no pages/404.tsui.`);
	if (!page.endsWith('.tsui')) return problem(`"${page}" is not a .tsui page.`);
	const route = { address: opens, params: match?.params ?? {}, status: match ? 200 : 404 };
	const lowered = lowerRouteAnchors(files);
	return 'problems' in lowered ? { route, problems: lowered.problems } : { route, entry: page, starters: lowered.files };
}

/**
 * A routed block with middleware/ files opens where its middleware sends a first visit with no cookies, with what it stored,
 * as its frame does: the block's files run under Node, `load` importing each by its name in the block.
 */
export async function openThroughMiddleware(block: CodeBlock, load: LoadFile): Promise<CodeBlock> {
	const route = block.route;
	if (!route || block.problems) return block;
	const refused = (message: string, file = ''): CodeBlock => ({ ...block, problems: [{ file, line: 0, column: 0, message }] });
	const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
	let files: ReturnType<typeof requestFiles>;
	try {
		files = requestFiles(block.files.map((file) => file.name));
	} catch (error) {
		return refused(message(error));
	}
	if (files.middleware.length === 0) return block;
	for (const file of files.middleware) {
		try {
			await load(file);
		} catch (error) {
			return refused(message(error), file);
		}
	}
	const shows = await visit(files, load, starterUrl(route.address), createCookieJar());
	const address = here(shows.url);
	if (shows.kind === 'answer')
		return { ...block, route: { address, params: {}, status: shows.response.status, answer: await responseText(shows.response) } };
	if (!shows.file.endsWith('.tsui')) return refused(`"${shows.file}" is not a .tsui page.`);
	const locals = JSON.parse(JSON.stringify(shows.http.locals)) as Record<string, unknown>;
	return { ...block, entry: shows.file, route: { address, params: shows.params, status: shows.status, locals } };
}

/** Every `<Code>` block of a page, its fences read as files. Throws on a malformed block. */
export function findCodeBlocks(source: string, file: string): CodeBlock[] {
	const lines = source.split('\n');
	const blocks: CodeBlock[] = [];
	let fence: string | undefined;
	for (let at = 0; at < lines.length; at++) {
		const line = lines[at]!.trim();
		if (fence) {
			if (line === fence) fence = undefined;
			continue;
		}
		const opensFence = FENCE.exec(line);
		if (opensFence) {
			fence = opensFence[1];
			continue;
		}
		const open = OPEN.exec(line);
		if (!open) continue;
		const files: CodeBlockFile[] = [];
		const startLine = at;
		let endLine = -1;
		for (at++; at < lines.length; at++) {
			const inner = lines[at]!.trim();
			if (CLOSE.test(inner)) {
				endLine = at;
				break;
			}
			if (inner === '') continue;
			const head = FENCE.exec(inner);
			if (!head) fail(file, at, 'only titled code fences may sit inside <Code>.');
			const title = TITLE.exec(head[3])?.[1];
			if (!title)
				fail(file, at, 'a fence inside <Code> needs title="name.tsui" (or .ts, .css).');
			const kind = (FILE_NAME.exec(title) ?? FOLDER_FILE.exec(title))?.[1];
			if (!kind || title.split('/').some((part) => part === '.' || part === '..'))
				fail(file, at, `"${title}" is not a file name ending in .tsui, .ts or .css.`);
			if (title === MODULE_NAME)
				fail(
					file,
					at,
					`"${MODULE_NAME}" is the name of the generated block module; pick another title.`,
				);
			if (files.some((existing) => existing.name === title))
				fail(file, at, `two fences inside <Code> are both titled "${title}".`);
			const body: string[] = [];
			const fenceAt = at;
			for (at++; at < lines.length && lines[at]!.trim() !== head[1]; at++)
				body.push(lines[at]!);
			if (at >= lines.length) fail(file, fenceAt, `the "${title}" fence is never closed.`);
			const allow = [...head[3]!.matchAll(ALLOW)].map(([, value]) => {
				const [, line, code, reason] = ALLOWED.exec(value!) ?? [];
				if (!code || !reason || !(Number(line) >= 1 && Number(line) <= body.length))
					fail(file, fenceAt, `allow="${value}" needs a line of "${title}", a warning code and a reason: allow="12 MARKLESS_CODE: why it stays".`);
				return { line: Number(line), code, reason };
			});
			files.push({ name: title, code: `${body.join('\n')}\n`, ...(allow.length > 0 && { allow }) });
		}
		if (endLine < 0) fail(file, startLine, '<Code> is never closed with </Code>.');
		const tsui = files.filter((entry) => entry.name.endsWith('.tsui'));
		if (tsui.length === 0) fail(file, startLine, '<Code> needs at least one .tsui fence.');
		const written = open[1]?.trim() ?? '';
		const named = ENTRY.exec(written)?.[1];
		if (named !== undefined && !tsui.some((entry) => entry.name === named))
			fail(file, startLine, `entry="${named}" names no .tsui fence in this <Code>.`);
		let entry = named ?? tsui[0]!.name;
		const opened = routeOpened(files, ADDRESS.exec(written)?.[1], (message) => fail(file, startLine, message));
		if (opened && named !== undefined)
			fail(file, startLine, 'a <Code> with pages/ files runs the page its address opens; drop entry= and set address= instead.');
		if (opened && 'entry' in opened) entry = opened.entry;
		const attributes = written.replace(ENTRY, '').replace(ADDRESS, '').trim();
		blocks.push({
			attributes,
			entry,
			files,
			startLine,
			endLine,
			...(opened && { route: opened.route }),
			...(opened && 'starters' in opened && { starters: opened.starters }),
			...(opened && 'problems' in opened && { problems: opened.problems }),
		});
	}
	return blocks;
}

/** `code` as the site's build reads it: each allowed warning's `markless-allow` ends its line, so no line moves. */
export function withAllowed(code: string, allow: CodeBlockFile['allow'] = []): string {
	const lines = code.split('\n');
	for (const { line, code: warning, reason } of allow) lines[line - 1] += ` // markless-allow ${warning}: ${reason}`;
	return lines.join('\n');
}

/** A block with no `.css` fence gets the shared sheet as its `PAGE_STYLE` tab. */
export function withPageStyle(block: CodeBlock, css: string): CodeBlock {
	if (block.files.some((file) => file.name.endsWith('.css'))) return block;
	return { ...block, files: [...block.files, { name: PAGE_STYLE, code: css }], pageStyle: true };
}

/** The shared sheet confined to the in-page starter render of the blocks that use it, where `body` is the `.code-stage` box. */
export function scopedPageStyle(css: string): string {
	return `@scope (.code-stage[data-shared-style]) {\n${css.replace(/(^|[\s,])body(?=[\s,{])/gm, '$1:scope')}}\n`;
}

/** The highlighted lines of one file, drawn under the textarea that holds its text. */
export async function codePane(file: CodeBlockFile, index = 0): Promise<CodePane> {
	const language = LANGUAGES[file.name.slice(file.name.lastIndexOf('.') + 1)] ?? 'ts';
	const code = editorText(file.code);
	const html = await highlightHtml(code, language);
	// The colour table hands back the style itself, so each run keeps shiki's light/dark pair.
	const styles = { classFor: (style: string) => style || undefined } as unknown as ColourTable;
	const lines = paneLines(html, new DocRegistry('code'), styles);
	const dot = file.name.lastIndexOf('.');
	const slash = file.name.lastIndexOf('/') + 1;
	return {
		name: file.name,
		dir: file.name.slice(0, slash),
		stem: file.name.slice(slash, dot > slash ? dot : undefined),
		ext: dot > 0 ? file.name.slice(dot) : '',
		tab: index === 0 ? FIRST_TAB : file.name,
		code,
		lines: lines.map((line) =>
			paneLine(
				line.id,
				line.runs.map((run) => ({ text: run.text, style: run.class?.replace(/^tsui-hover ?/, '') })),
			),
		),
	};
}

function paneLine(id: string, runs: readonly PaintedRun[]): CodeLine {
	const coloured: CodeRun[] = [];
	let lead = '';
	for (const run of foldRuns(runs)) {
		if (run.style === undefined) {
			lead += run.text;
			continue;
		}
		const at = `r${coloured.length}`;
		coloured.push(lead ? { id: at, lead, text: run.text, style: run.style } : { id: at, text: run.text, style: run.style });
		lead = '';
	}
	return lead ? { id, runs: coloured, tail: lead } : { id, runs: coloured };
}

function pageSlug(file: string): string {
	const at = file.lastIndexOf('/pages/');
	const route = at < 0 ? file : file.slice(at + '/pages/'.length);
	return route
		.replace(/\.mdx$/, '')
		.replace(/[^A-Za-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}

function specifier(fromFile: string, toFile: string): string {
	const path = relative(dirname(fromFile), toFile);
	return path.startsWith('.') ? path : `./${path}`;
}

/** The props a page's default export destructures by name, or undefined when it takes them some other way (then it gets all of them). */
export function destructuredProps(code: string): ReadonlySet<string> | undefined {
	let body: ReturnType<typeof parseSource>['program']['body'];
	try {
		body = parseSource(code, 'page.tsui').program.body;
	} catch {
		return undefined;
	}
	const exported = body.find((node) => node.type === 'ExportDefaultDeclaration')?.declaration;
	const pattern = exported && is.Function(exported) ? exported.params[0] : undefined;
	if (pattern?.type !== 'ObjectPattern') return undefined;
	const names = new Set<string>();
	for (const property of pattern.properties) {
		if (property.type !== 'Property' || property.computed || property.key.type !== 'Identifier') return undefined;
		names.add(property.key.name);
	}
	return names;
}

/** The generated module for one block: `<Code>` with the starter projected in as its first result. */
export function codeBlockModule(input: {
	readonly block: CodeBlock;
	readonly panes: readonly CodePane[];
	readonly moduleFile: string;
	readonly componentFile: string;
	readonly page: string;
	/** The block's `.css` files that draw an ink drawing, each linked with its `inkSheetName` after it. */
	readonly inked?: ReadonlySet<string>;
}): string {
	const { block, panes, moduleFile, componentFile, page, inked } = input;
	// The engine runs the first .tsui in `files`; the tabs keep the page's order.
	const ordered = [
		...block.files.filter((file) => file.name === block.entry),
		...block.files.filter((file) => file.name !== block.entry),
	];
	const files = ordered.map(({ name, code }) => ({ name, code }));
	const attributes = block.attributes ? ` ${block.attributes}` : '';
	const sheets = ordered
		.filter((file) => file.name.endsWith('.css'))
		.flatMap((file) =>
			block.pageStyle && file.name === PAGE_STYLE
				? [`../${SCOPED_PAGE_STYLE}`]
				: inked?.has(file.name)
					? [`./${fileOnDisk(file.name)}`, `./${fileOnDisk(inkSheetName(file.name))}`]
					: [`./${fileOnDisk(file.name)}`],
		);
	const sheetImports = sheets
		.map((sheet, index) => `import sheet${index} from ${JSON.stringify(`${sheet}?url`)};\n`)
		.join('');
	const stylesheets = sheets.length > 0 ? ` stylesheets={[${sheets.map((_, index) => `sheet${index}`).join(', ')}]}` : '';
	const sharedStyle = block.pageStyle ? ' sharedStyle' : '';
	const route = block.route;
	// The props the frame's router hands the page, `routePageProps` of its params, status and address, less any it does not take.
	const takes = route && destructuredProps(block.files.find((file) => file.name === block.entry)?.code ?? '');
	const href = route && JSON.stringify(starterUrl(route.address).href);
	// `http` goes to a page that names it, or to one taking its props whole in a block whose middleware stored locals.
	const http = route !== undefined && (takes ? takes.has('http') : route.locals !== undefined);
	const props = route
		? Object.entries({
				params: JSON.stringify(route.params),
				status: String(route.status),
				url: `new URL(${href})`,
				...(http && { http: `starterHttp(${JSON.stringify(route.locals ?? {})}, ${href})` }),
			})
				.filter(([name]) => !takes || takes.has(name))
				.map(([name, value]) => ` ${name}={${value}}`)
				.join('')
		: '';
	const routedImport = route
		? `import RoutedStage from ${JSON.stringify(specifier(moduleFile, join(dirname(componentFile), ROUTED_STAGE)))};\n`
		: '';
	const refused = block.problems !== undefined;
	const answered = route?.answer !== undefined;
	const starter = !route
		? '<Starter />'
		: refused
			? `<RoutedStage address={${JSON.stringify(route.address)}} />`
			: answered
				? `<RoutedStage address={${JSON.stringify(route.address)}}>
			<pre class="code-response">{${JSON.stringify(route.answer)}}</pre>
		</RoutedStage>`
				: `<RoutedStage address={${JSON.stringify(route.address)}}>
			<Starter${props} />
		</RoutedStage>`;
	const starterImport = refused || answered ? '' : `import Starter from ${JSON.stringify(`./${fileOnDisk(block.entry)}`)};\n`;
	const httpImport =
		http && !refused && !answered
			? `import { starterHttp } from ${JSON.stringify(specifier(moduleFile, join(dirname(componentFile), STARTER_HTTP)))};\n`
			: '';
	const problems = refused ? ` problems={${JSON.stringify(block.problems)}}` : '';
	// Only a block whose frame takes over from an inert starter links the script that holds its first press, so other pages load none of it.
	const takesOver = route !== undefined || PAYLOAD.test(block.attributes);
	const firstPressImport = takesOver
		? `import FirstPress from ${JSON.stringify(specifier(moduleFile, join(dirname(componentFile), FIRST_PRESS)))};\n`
		: '';
	return `// Written by tooling/code-blocks.ts from ${page}. Edit the page, not this file.
import Code from ${JSON.stringify(specifier(moduleFile, componentFile))};
${routedImport}${firstPressImport}${starterImport}${httpImport}${sheetImports}
const files = ${JSON.stringify(files)};

const panes = ${JSON.stringify(panes)};

export default function CodeBlock() @{
	${takesOver ? '<>\n\t' : ''}<Code files={files} panes={panes}${attributes}${sharedStyle}${stylesheets}${problems}${takesOver ? ' inertStarter' : ''}>
		${starter}
	</Code>${takesOver ? '\n\t<FirstPress />\n\t</>' : ''}
}
`;
}

/** Writes a generated file only when its text changed, so a concurrent load never reads it half-written. */
function writeGenerated(file: string, text: string): void {
	try {
		if (readFileSync(file, 'utf8') === text) return;
	} catch {}
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, text);
}

/** Rewrites a page's `<Code>` blocks into imports of generated modules; `write` receives each file. */
export async function rewriteCodeBlocks(
	source: string,
	file: string,
	root: string,
	write: (path: string, text: string) => void = writeGenerated,
	importFile: (path: string, version: string) => Promise<unknown> = importWritten,
): Promise<string | undefined> {
	const blocks = findCodeBlocks(source, file);
	if (blocks.length === 0) return undefined;
	const lines = source.split('\n');
	const imports: string[] = [];
	const slug = pageSlug(file);
	const componentFile = join(root, CODE_COMPONENT);
	const page = relative(root, file);
	const pageStyle = readFileSync(PAGE_STYLE_SOURCE, 'utf8');
	write(join(root, CODE_GENERATED_DIR, SCOPED_PAGE_STYLE), scopedPageStyle(pageStyle));
	for (const [index, found] of blocks.entries()) {
		const dir = join(root, CODE_GENERATED_DIR, `${slug}-${index + 1}`);
		const moduleFile = join(dir, MODULE_NAME);
		const styled = withPageStyle(found, pageStyle);
		const lowered = new Map(styled.starters?.map((starter) => [starter.name, starter.code]));
		for (const starter of styled.files) write(join(dir, fileOnDisk(starter.name)), withAllowed(lowered.get(starter.name) ?? starter.code, starter.allow));
		const version = createHash('sha256').update(JSON.stringify(styled.files)).digest('hex').slice(0, 16);
		const block = await openThroughMiddleware(styled, (name) => importFile(join(dir, fileOnDisk(name)), version));
		const inked = new Set<string>();
		for (const file of block.files) {
			if (!file.name.endsWith('.css') || (block.pageStyle && file.name === PAGE_STYLE)) continue;
			const sheet = inkSheet(file.code);
			if (sheet === '') continue;
			inked.add(file.name);
			write(join(dir, fileOnDisk(inkSheetName(file.name))), sheet);
		}
		const panes = await Promise.all(block.files.map((file, index) => codePane(file, index)));
		write(moduleFile, codeBlockModule({ block, panes, moduleFile, componentFile, page, inked }));
		const local = `CodeBlock${index + 1}`;
		imports.push(`import ${local} from ${JSON.stringify(specifier(file, moduleFile))};`);
		lines.splice(
			block.startLine,
			block.endLine - block.startLine + 1,
			`<${local} />`,
			...Array.from({ length: block.endLine - block.startLine }, () => ''),
		);
	}
	const body = lines.join('\n').replace(/^import\s+Code\s+from\s+['"][^'"]+['"];?[ \t]*\n/m, '');
	// The blank line matters: MDX reads an import touching the next line as prose.
	return `${imports.join('\n')}\n\n${body}`;
}

// Node strips the types of a written .ts file as it imports it; the version makes an edited block import its files again.
function importWritten(path: string, version: string): Promise<unknown> {
	return import(`${pathToFileURL(path).href}?v=${version}`);
}

/** Writes the blocks of every page whose modules are not on disk yet. */
async function writeMissingBlocks(root: string): Promise<void> {
	for (const page of shippedPages()) {
		const file = join(PAGES_DIR, page);
		const source = readFileSync(file, 'utf8');
		const written = findCodeBlocks(source, file).every((_, index) =>
			existsSync(join(root, CODE_GENERATED_DIR, `${pageSlug(file)}-${index + 1}`, MODULE_NAME)),
		);
		if (!written) await rewriteCodeBlocks(source, file, root);
	}
}

export function codeBlocks(): Plugin {
	let root = process.cwd();
	return {
		name: 'compiled-website:code-blocks',
		enforce: 'pre',
		async configResolved(config) {
			root = config.root;
			// A build remembers a file it once looked for and did not find, and the sound rounds import blocks of other pages.
			if (config.command === 'build') await writeMissingBlocks(root);
		},
		transform: {
			order: 'pre',
			filter: { id: /\.mdx(?:$|\?)/ },
			async handler(code: string, id: string) {
				const file = id.split('?', 1)[0] ?? id;
				if (!file.endsWith('.mdx') || !code.includes('<Code')) return;
				this.addWatchFile(PAGE_STYLE_SOURCE);
				const next = await rewriteCodeBlocks(code, file, root);
				return next === undefined ? undefined : { code: next, map: null };
			},
		},
	};
}
