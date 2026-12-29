import { RolldownMagicString } from 'rolldown';
import { isCSSRequest, type Plugin } from 'vite';
import { basename, dirname, join, normalize, relative } from 'pathe';
import { joinURL } from 'ufo';
import {
	BindingFlags,
	parse,
	type IdentifierReference,
	type Node,
	type Reference,
	type SourceFile as Module,
	type Span,
	type StaticMemberExpression,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import {
	testProvesGlobalPresent,
	type BrowserRunSite,
	type PlainExportsArtifact,
} from '@markless/compiler';
import { isAppModule } from '../build/byte-attribution.ts';
import type { MarklessDevErrorPayload } from '../dev-error/index.ts';
import { CALL_REACH_RESOLVE } from '../hooks/call-reach.ts';
import { BROWSER_RUN_SITE_META, PLAIN_EXPORT_IMPORTS_META } from '../source-module.ts';
import { MARKLESS_VIRTUAL_PREFIX } from '../transform.ts';
import { isWriteTarget } from '../write-target.ts';

type PlainExportImports = PlainExportsArtifact['importSources'];
import { STRING_EXPORT_QUERY } from '../virtual-ids.ts';

export const NODE_IN_BROWSER_ERROR = 'MARKLESS_NODE_IN_BROWSER';

// Vite resolves a Node built-in, or a file a package's "browser" field maps to false, to this id in a browser build.
const VITE_BROWSER_EXTERNAL = '__vite-browser-external';
// The dependency optimizer names a browser-externalized built-in `browser-external:<specifier>`.
const OPTIMIZER_BROWSER_EXTERNAL = 'browser-external:';
const VITE_RESOLVE_PLUGIN = 'rolldown:vite-resolve';

// Node gives a new module only a `node:` name, so the bare names no longer grow.
// prettier-ignore
const BARE_BUILTIN_NAMES = [
	'_http_agent', '_http_client', '_http_common', '_http_incoming', '_http_outgoing',
	'_http_server', '_stream_duplex', '_stream_passthrough', '_stream_readable',
	'_stream_transform', '_stream_wrap', '_stream_writable', '_tls_common', '_tls_wrap', 'assert',
	'async_hooks', 'buffer', 'child_process', 'cluster', 'console', 'constants', 'crypto',
	'dgram', 'diagnostics_channel', 'dns', 'domain', 'events', 'fs', 'http', 'http2', 'https',
	'inspector', 'module', 'net', 'os', 'path', 'perf_hooks', 'process', 'punycode',
	'querystring', 'readline', 'repl', 'stream', 'string_decoder', 'sys', 'timers', 'tls',
	'trace_events', 'tty', 'url', 'util', 'v8', 'vm', 'wasi', 'worker_threads', 'zlib',
];

/** Specifiers that name a Node built-in: `node:*`, `bun:*`, or a bare built-in and its subpaths. */
export const NODE_BUILTIN_SPECIFIER = new RegExp(
	`^(?:node:|bun:|(?:${BARE_BUILTIN_NAMES.join('|')})(?:/|$))`,
);

export function isNodeBuiltinSpecifier(specifier: string): boolean {
	return NODE_BUILTIN_SPECIFIER.test(specifier);
}

/** Free names that only exist in Node; a browser throws a ReferenceError on any of them. */
export const NODE_ONLY_GLOBALS = ['process', 'Buffer', 'global', '__dirname', '__filename', 'require'] as const;
const NODE_GLOBAL_WORD = new RegExp(`\\b(?:${NODE_ONLY_GLOBALS.join('|')})\\b`);

export interface NodeGlobalUse {
	readonly name: string;
	readonly line: number;
	readonly column: number;
	readonly code: string;
}

function parsed(code: string): Module | undefined {
	for (const options of [
		{ lang: 'js', sourceType: 'module' },
		{ lang: 'js', sourceType: 'commonjs' },
		{ lang: 'ts', sourceType: 'module' },
	] as const) {
		const module = parse(code, { ...options, analyze: true });
		if (!module.diagnostics.some((diagnostic) => diagnostic.severity === 'error')) return module;
	}
	return undefined;
}

function contains(outer: Span | null, inner: Span) {
	return !!outer && outer.start <= inner.start && inner.end <= outer.end;
}

function hasTypeof(module: Module, within: Node, name: string) {
	return module.references.some(
		(reference) =>
			reference.binding === null &&
			reference.name === name &&
			contains(within, reference.node) &&
			isTypeofOperand(module, reference.node),
	);
}

function isTypeofOperand(module: Module, node: Node) {
	const parent = module.parentOf(node);
	return parent?.type === 'UnaryExpression' && parent.operator === 'typeof';
}

const NOT_A_FLAG =
	BindingFlags.Parameter | BindingFlags.CatchVariable | BindingFlags.Import | BindingFlags.Exported;

// A local variable declared once, never written after its initialiser, which tests `typeof name`.
function isTypeofFlag(module: Module, identifier: IdentifierReference, name: string) {
	const binding = module.referenceOf(identifier)?.binding;
	if (!binding || !binding.has(BindingFlags.Variable) || binding.has(NOT_A_FLAG)) return false;
	if (binding.declarations.length !== 1 || binding.references.some((reference) => reference.isWrite)) return false;
	const declarator = module.parentOf(binding.declarations[0]!);
	if (declarator?.type !== 'VariableDeclarator' || declarator.id !== binding.declarations[0]) return false;
	return !!declarator.init && hasTypeof(module, declarator.init, name);
}

// The identifiers a test reads directly or through `&&`, `||`, `!` and parentheses.
function* testOperands(test: Node): Generator<IdentifierReference> {
	if (test.type === 'Identifier') yield test;
	else if (test.type === 'LogicalExpression' && test.operator !== '??') {
		yield* testOperands(test.left);
		yield* testOperands(test.right);
	} else if (test.type === 'UnaryExpression' && test.operator === '!') yield* testOperands(test.argument);
	else if (test.type === 'ParenthesizedExpression') yield* testOperands(test.expression);
}

// `typeof X` anywhere in `test`, or held in a never-reassigned flag `test` reads, so a branch that runs only where X exists counts as guarded.
function testsTypeof(module: Module, test: Node, name: string) {
	if (hasTypeof(module, test, name)) return true;
	for (const operand of testOperands(test)) if (isTypeofFlag(module, operand, name)) return true;
	return false;
}

const provesPresent = (module: Module, test: Node, name: string, outcome: boolean) =>
	testProvesGlobalPresent(module, test, name, outcome);

function allowedUse(module: Module, reference: Reference) {
	const parent = module.parentOf(reference.node);
	const { name } = reference;
	if (name === 'process' && isEnvOf(parent, reference.node)) return true;
	// A bundler-resolved `require("x")`: the import rule judges what it reaches.
	if (
		name === 'require' &&
		parent?.type === 'CallExpression' &&
		parent.callee === reference.node &&
		parent.arguments.length === 1 &&
		is.StringLiteral(parent.arguments[0])
	)
		return true;
	return guardedUse(module, reference);
}

function isEnvOf(member: Node | null, process: Node): member is StaticMemberExpression {
	return (
		member?.type === 'MemberExpression' &&
		member.object === process &&
		!member.computed &&
		member.property.type === 'Identifier' &&
		member.property.name === 'env'
	);
}

// `typeof X`, or a branch that runs only where X exists.
function guardedUse(module: Module, reference: Reference) {
	const { node, name } = reference;
	if (isTypeofOperand(module, node)) return true;
	for (const ancestor of module.ancestors(node)) {
		if (ancestor === node) continue;
		if (ancestor.type === 'ConditionalExpression' || ancestor.type === 'IfStatement') {
			const { test, consequent, alternate } = ancestor;
			if (contains(test, node)) continue;
			if (
				(contains(consequent, node) && provesPresent(module, test, name, true)) ||
				(contains(alternate, node) && provesPresent(module, test, name, false)) ||
				testsTypeof(module, test, name)
			)
				return true;
		} else if (ancestor.type === 'LogicalExpression' && contains(ancestor.right, node)) {
			const { left, operator } = ancestor;
			if (
				(operator !== '??' && provesPresent(module, left, name, operator === '&&')) ||
				testsTypeof(module, left, name)
			)
				return true;
		}
	}
	return false;
}

function lineAndColumn(code: string, offset: number) {
	let line = 1;
	let lineStart = 0;
	for (let index = code.indexOf('\n'); index !== -1 && index < offset; index = code.indexOf('\n', index + 1)) {
		line++;
		lineStart = index + 1;
	}
	const lineEnd = code.indexOf('\n', offset);
	return {
		line,
		column: offset - lineStart + 1,
		code: code.slice(lineStart, lineEnd === -1 ? undefined : lineEnd).trim().slice(0, 120),
	};
}

/**
 * The places `code` uses a Node-only global a browser does not have. `typeof X`, a branch that runs
 * only after testing `typeof X` (inline or held in a never-reassigned variable), a branch that runs only
 * where `'X' in globalThis` (or `window`, `self`) came out true, `process.env`
 * (Vite replaces it, Vitest's browser runner provides it) and a literal `require("x")` (the bundler resolves it) are allowed.
 */
export function nodeGlobalUses(code: string): NodeGlobalUse[] {
	if (!NODE_GLOBAL_WORD.test(code)) return [];
	const module = parsed(code);
	return module ? globalUsesIn(module, code) : [];
}

interface GlobalUseSite {
	readonly use: NodeGlobalUse;
	readonly name: string;
	readonly start: number;
	readonly end: number;
	readonly write: boolean;
}

function globalUsesIn(module: Module, code: string): NodeGlobalUse[] {
	return globalUseSites(module, code).map((site) => site.use);
}

function globalUseSites(module: Module, code: string): GlobalUseSite[] {
	const sites: GlobalUseSite[] = [];
	for (const reference of module.references) {
		if (reference.binding !== null) continue;
		if (!(NODE_ONLY_GLOBALS as readonly string[]).includes(reference.name)) continue;
		if (reference.inTypePosition) continue;
		if (allowedUse(module, reference)) continue;
		const { node } = reference;
		sites.push({
			use: { name: reference.name, ...lineAndColumn(code, node.start) },
			name: reference.name,
			start: node.start,
			end: node.end,
			write: isWriteTarget(module, node),
		});
	}
	return sites;
}

export const SERVER_IN_BROWSER_ERROR = 'MARKLESS_SERVER_IN_BROWSER';

const WHOLE_ENV = 'process.env';
const SERVER_ENV_SPECIFIER = 'virtual:markless-server-env';
const SERVER_ENV_ID_PREFIX = `\0${SERVER_ENV_SPECIFIER}?`;
const SERVER_ENV_SPECIFIER_RE = /^virtual:markless-server-env\?/;
const SERVER_ENV_LOCAL = '__marklessServerEnv';
const NODE_GLOBAL_SPECIFIER = 'virtual:markless-node-global';
const NODE_GLOBAL_ID_PREFIX = `\0${NODE_GLOBAL_SPECIFIER}?`;
const NODE_GLOBAL_SPECIFIER_RE = /^virtual:markless-node-global\?/;
const NODE_GLOBAL_LOCAL = '__marklessNodeGlobal';

export interface ServerEnvRead {
	/** The variable read, or `process.env` for the whole object or a computed key. */
	readonly name: string;
	readonly start: number;
	readonly end: number;
}

/** The `process.env` reads in `code` a browser gets `undefined` for: any but `NODE_ENV`, a write, or a guarded use. */
export function serverEnvReads(code: string): ServerEnvRead[] {
	if (!NODE_GLOBAL_WORD.test(code)) return [];
	const module = parsed(code);
	return module ? envReadsIn(module) : [];
}

function envReadsIn(module: Module): ServerEnvRead[] {
	const reads: ServerEnvRead[] = [];
	for (const reference of module.references) {
		if (reference.binding !== null || reference.name !== 'process' || reference.inTypePosition)
			continue;
		const env = module.parentOf(reference.node);
		if (!isEnvOf(env, reference.node)) continue;
		if (guardedUse(module, reference)) continue;
		const member = module.parentOf(env);
		const named =
			member?.type === 'MemberExpression' &&
			member.object === env &&
			!member.computed &&
			member.property.type === 'Identifier'
				? member.property.name
				: undefined;
		if (named === 'NODE_ENV') continue;
		const read = named ? member! : env;
		if (isWriteTarget(module, read)) continue;
		reads.push({ name: named ?? WHOLE_ENV, start: read.start, end: read.end });
	}
	return reads;
}

/** The module a browser build imports in place of `importer`'s env reads, one export per variable. */
export function serverEnvSpecifier(importer: string, names: readonly string[]): string {
	return valuesSpecifier(SERVER_ENV_SPECIFIER, importer, names);
}

function valuesSpecifier(specifier: string, importer: string, names: readonly string[]) {
	return `${specifier}?${new URLSearchParams({ from: importer, names: names.join(',') })}`;
}

function valuesQuery(id: string) {
	const query = new URLSearchParams(id.slice(id.indexOf('?') + 1));
	return { importer: query.get('from') ?? '', names: (query.get('names') ?? '').split(',') };
}

// Each site reads its value from a module of its own, so tree-shaking tells which sites the page keeps.
function importValues(
	output: RolldownMagicString,
	sites: readonly { readonly name: string; readonly start: number; readonly end: number }[],
	specifier: string,
	local: string,
	id: string,
) {
	const names = [...new Set(sites.map((site) => site.name))];
	for (const site of sites) output.overwrite(site.start, site.end, `${local}${names.indexOf(site.name)}`);
	const bindings = names.map((name, index) => `${JSON.stringify(name)} as ${local}${index}`);
	output.prepend(
		`import { ${bindings.join(', ')} } from ${JSON.stringify(valuesSpecifier(specifier, id, names))};\n`,
	);
}

/** Where a dev page reports an env read its browser performs; the dev server shows the refusal on the page and in the terminal. */
export const SERVER_ENV_READ_PATH = '/_markless/server-in-browser';

// Dev loads whole modules, so a read reports itself when performed: hoisted for import cycles, through the browser's own fetch.
function reportEnvReads(output: RolldownMagicString, sites: readonly ServerEnvRead[], from: string, reportUrl: string) {
	for (const site of sites) output.overwrite(site.start, site.end, `${SERVER_ENV_LOCAL}(${JSON.stringify(site.name)})`);
	const report = `${reportUrl}?${new URLSearchParams({ from })}&name=`;
	const thrown = `${SERVER_IN_BROWSER_ERROR}: ${from} reads a server env value in the browser. The page and the terminal show why.`;
	output.prepend(
		`function ${SERVER_ENV_LOCAL}(name) { globalThis.fetch(${JSON.stringify(report)} + encodeURIComponent(name)).catch(() => {}); throw new Error(${JSON.stringify(thrown)}); }\n`,
	);
}

// Each export holds a value no constant folding sees through, so a use the browser keeps names its export.
function valuesModule(names: readonly string[]) {
	return names
		.map(
			(name, index) =>
				`const v${index} = [];\nexport { v${index} as ${JSON.stringify(name)} };`,
		)
		.join('\n');
}

export interface ChainLink {
	readonly id: string;
	readonly dynamic: boolean;
}

export interface ImporterGraph {
	importers(id: string): { readonly static: readonly string[]; readonly dynamic: readonly string[] };
	isEntry(id: string): boolean;
}

/** The shortest import chain from an entry to `id`, entry first; a link is `dynamic` when reached by `import()`. */
export function importChain(graph: ImporterGraph, id: string): ChainLink[] {
	const reachedFrom = new Map<string, { toward: string; dynamic: boolean } | null>([[id, null]]);
	const queue = [id];
	let root = id;
	for (let index = 0; index < queue.length; index++) {
		const current = queue[index]!;
		const { static: staticImporters, dynamic } = graph.importers(current);
		if (graph.isEntry(current) || (staticImporters.length === 0 && dynamic.length === 0)) {
			root = current;
			break;
		}
		for (const [importers, isDynamic] of [
			[staticImporters, false],
			[dynamic, true],
		] as const) {
			for (const importer of importers) {
				if (reachedFrom.has(importer)) continue;
				reachedFrom.set(importer, { toward: current, dynamic: isDynamic });
				queue.push(importer);
			}
		}
	}
	const chain: ChainLink[] = [{ id: root, dynamic: false }];
	for (let step = reachedFrom.get(root); step; step = reachedFrom.get(step.toward)) {
		chain.push({ id: step.toward, dynamic: step.dynamic });
	}
	return chain;
}

export type NodeInBrowserViolation =
	| { readonly kind: 'builtin'; readonly importer: string; readonly specifier: string }
	| { readonly kind: 'browser-field'; readonly importer: string }
	| { readonly kind: 'global'; readonly importer: string; readonly use: NodeGlobalUse };

export type ServerInBrowserViolation =
	| { readonly kind: 'env-file'; readonly importer: string }
	| { readonly kind: 'server-env'; readonly importer: string; readonly names: readonly string[] };

function describeServerFinding(violation: ServerInBrowserViolation) {
	switch (violation.kind) {
		case 'env-file':
			return 'is an env file: Vite loads its values for the server, and this import would ship its text';
		case 'server-env':
			return `reads ${violation.names.map((name) => (name === WHOLE_ENV ? name : `${WHOLE_ENV}.${name}`)).join(', ')}, which the browser gets as undefined`;
	}
}

function displayId(id: string, root: string) {
	const clean = id.replace(/^\0/, '').replace(/\?.*$/, '');
	const relativeToRoot = (path: string) => (path.startsWith('/') && root ? relative(root, path) : path);
	if (clean.startsWith(MARKLESS_VIRTUAL_PREFIX)) {
		const [kind = '', ...source] = clean.slice(MARKLESS_VIRTUAL_PREFIX.length).split(':');
		const file = decodeURIComponent(source.join(':'));
		return `${relativeToRoot(file)} (Markless ${kind.replaceAll('-', ' ')} module)`;
	}
	return relativeToRoot(clean);
}

const FINDING_ORDER = { builtin: 0, 'browser-field': 1, global: 2 } as const;

function compareFindings(a: NodeInBrowserViolation, b: NodeInBrowserViolation): number {
	if (a.kind !== b.kind) return FINDING_ORDER[a.kind] - FINDING_ORDER[b.kind];
	if (a.kind === 'global' && b.kind === 'global')
		return a.use.line - b.use.line || a.use.column - b.use.column;
	if (a.kind === 'builtin' && b.kind === 'builtin')
		return a.specifier < b.specifier ? -1 : a.specifier > b.specifier ? 1 : 0;
	return 0;
}

function describeFinding(violation: NodeInBrowserViolation) {
	switch (violation.kind) {
		case 'builtin':
			return `imports "${violation.specifier}", a Node built-in module`;
		case 'browser-field':
			return 'imports a module its package removes from browser builds (its package.json "browser" field maps it to false)';
		case 'global':
			return `uses \`${violation.use.name}\` at ${violation.use.line}:${violation.use.column}, a global only Node has: ${violation.use.code}`;
	}
}

/** The plain exports of `importer`, a compiled `.tsui` module, whose code imports `imported` (a resolved id or a specifier). */
export type PlainExportCarriers = (importer: string, imported: string) => readonly string[];

const noCarriers: PlainExportCarriers = () => [];

/** The browser-run code a chain module holds, when it is a symbol module that reaches a server module import. */
export type BrowserRunSites = (id: string) => BrowserRunSite | undefined;

const noSites: BrowserRunSites = () => undefined;

const browserRunSites =
	(context: { getModuleInfo(id: string): { readonly meta?: unknown } | null }): BrowserRunSites =>
	(id) =>
		(context.getModuleInfo(id)?.meta as { readonly [BROWSER_RUN_SITE_META]?: BrowserRunSite } | undefined)?.[
			BROWSER_RUN_SITE_META
		];

const siteLine = (site: BrowserRunSite) => `      ${site.what} is browser code: ${site.runsWhen}`;

const asksAgain = (sites: Set<BrowserRunSite>) =>
	[...sites].some((site) => site.kind === 'async-computed-runner');

const browserRunFix = (sites: Set<BrowserRunSite>) =>
	sites.size === 0
		? []
		: [
				...(asksAgain(sites)
					? [
							'When what the read depends on is a choice the visitor makes, such as an opened row or a tab, put it in the page address (`?open=5`) and read it from the page\'s `url`: the page then asks the server for the value. Or find it in data the page already loaded (`rows.find((row) => row.id === openId)`).',
						]
					: []),
				`Fix for ${[...sites].map((site) => site.what).join(', ')}: code that runs in the browser after the page wakes cannot read a server module. Read it only in code that runs before the page is shown (the component body, or a computed no browser change re-runs), and hand the browser the result; or have the browser code fetch an API route that reads it.`,
			];

// The page code at fault, for a first line that names it.
const browserRunCause = (named: ReadonlySet<BrowserRunSite>, needs: string) =>
	[...named].map((site) => `${site.what} ${needs}, but ${site.runsWhen}`).join('; ');

const carriedLine = (names: readonly string[], what = 'the next module') =>
	`      its plain export${names.length > 1 ? 's' : ''} ${names.map((name) => `\`${name}\``).join(', ')} import${names.length > 1 ? '' : 's'} ${what}`;

// Each chain module, and below a `.tsui` module the plain exports that carry the next import.
function chainLines(
	chain: readonly ChainLink[],
	root: string,
	carriers: PlainExportCarriers,
	carried: Set<string>,
	sites: BrowserRunSites = noSites,
	named: Set<BrowserRunSite> = new Set(),
): string[] {
	return chain.flatMap((link, index) => {
		const arrow = index === 0 ? '  ' : link.dynamic ? '  → import() ' : '  → ';
		const next = chain[index + 1];
		const names = next ? carriers(link.id, next.id) : [];
		for (const name of names) carried.add(name);
		const site = sites(link.id);
		if (site) named.add(site);
		return [
			`${arrow}${displayId(link.id, root)}`,
			...(names.length > 0 ? [carriedLine(names)] : []),
			...(site ? [siteLine(site)] : []),
		];
	});
}

const plainExportFix = (carried: Set<string>) =>
	carried.size === 0
		? []
		: [
				`Fix for ${[...carried].map((name) => `\`${name}\``).join(', ')}: a .tsui file's plain exports ship to the browser with the file, so server-only code does not belong there. Move it into a .ts module that only server code imports, or load it inside \`if (import.meta.env.SSR)\` with \`await import(...)\`.`,
			];

/** Why a browser build or a dev request is refused, in the parts the error page shows apart. */
interface BrowserRefusal {
	readonly code: string;
	readonly cause: string;
	/** Each import chain once, and what its last module does. */
	readonly chains: string;
	readonly why: string;
	readonly fixes: readonly string[];
}

const refusalMessage = ({ code, cause, chains, why, fixes }: BrowserRefusal) =>
	[`${code}: ${cause}.`, '', chains, '', why, ...fixes].join('\n');

/** A refused dev request, with what the error page over the open page shows. */
class BrowserRefusalError extends Error {
	readonly payload: MarklessDevErrorPayload;
	constructor(refusal: BrowserRefusal, id: string) {
		const details = refusalMessage(refusal);
		super(details);
		const { code, cause, chains, why, fixes } = refusal;
		this.payload = {
			version: 1,
			id,
			kind: 'compile',
			diagnostics: [
				{
					code,
					message: `${cause}.`,
					why,
					suggestion: fixes.join('\n').replace(/^Fix: /, ''),
					frame: chains,
					docsUrl: `https://markless.dev/errors/${code}`,
				},
			],
			details,
		};
	}
}

export const nodeInBrowserMessage = (...found: Parameters<typeof nodeInBrowser>): string =>
	refusalMessage(nodeInBrowser(...found));

function nodeInBrowser(
	environment: string,
	violations: readonly NodeInBrowserViolation[],
	chainOf: (id: string) => readonly ChainLink[],
	root: string,
	carriers: PlainExportCarriers = noCarriers,
	sites: BrowserRunSites = noSites,
): BrowserRefusal {
	const byImporter = new Map<string, NodeInBrowserViolation[]>();
	for (const violation of violations) {
		const list = byImporter.get(violation.importer) ?? [];
		list.push(violation);
		byImporter.set(violation.importer, list);
	}
	const carried = new Set<string>();
	const named = new Set<BrowserRunSite>();
	let everyFindingNamed = true;
	const sections = [...byImporter].map(([importer, findings]) => {
		const chain = chainOf(importer);
		everyFindingNamed &&= chain.some((link) => sites(link.id));
		const lines = chainLines(chain, root, carriers, carried, sites, named);
		// Imports resolve concurrently, so findings are ordered by what they name, not by when they were recorded.
		const described = [
			...new Set(
				findings.toSorted(compareFindings).flatMap((finding) => {
					const names = finding.kind === 'builtin' ? carriers(importer, finding.specifier) : [];
					for (const name of names) carried.add(name);
					return [
						`      ${describeFinding(finding)}`,
						...(names.length > 0 ? [carriedLine(names, 'it')] : []),
					];
				}),
			),
		];
		return [...lines, ...described].join('\n');
	});
	return {
		code: NODE_IN_BROWSER_ERROR,
		cause: everyFindingNamed
			? browserRunCause(named, 'needs Node')
			: `Node-only code is reachable from the browser build ("${environment}")`,
		chains: sections.join('\n\n'),
		why: 'A browser cannot run Node code: Vite would ship an empty stand-in that breaks when it is used.',
		fixes: [
			...(everyFindingNamed
				? []
				: [
						'Fix: move what the browser side needs (a constant, a type, a pure function) into a module that imports nothing from Node, and import that module instead. Keep Node work in server-only files.',
					]),
			...browserRunFix(named),
			...plainExportFix(carried),
		],
	};
}

export const serverInBrowserMessage = (...found: Parameters<typeof serverInBrowser>): string =>
	refusalMessage(serverInBrowser(...found));

/** What refuses a browser build that keeps a server env read or imports an env file. */
function serverInBrowser(
	environment: string,
	violations: readonly ServerInBrowserViolation[],
	chainOf: (id: string) => readonly ChainLink[],
	root: string,
	carriers: PlainExportCarriers = noCarriers,
	sites: BrowserRunSites = noSites,
): BrowserRefusal {
	const carried = new Set<string>();
	const named = new Set<BrowserRunSite>();
	let everyFindingNamed = true;
	const sections = violations.map((violation) => {
		const chain = chainOf(violation.importer);
		everyFindingNamed &&= chain.some((link) => sites(link.id));
		const lines = chainLines(chain, root, carriers, carried, sites, named);
		return [...lines, `      ${describeServerFinding(violation)}`].join('\n');
	});
	return {
		code: SERVER_IN_BROWSER_ERROR,
		cause: everyFindingNamed
			? browserRunCause(named, 'reads a server env value or env file')
			: `a server env value or env file is reachable from the browser build ("${environment}")`,
		chains: sections.join('\n\n'),
		why: 'A browser reads a server env value as undefined, and an env file it imports ships its text to every visitor.',
		fixes: [
			'Fix: inside `if (import.meta.env.SSR)`, load the code that reads it with `await import(...)`; in the browser half, fetch an API route that calls it.',
			...browserRunFix(named),
			...plainExportFix(carried),
		],
	};
}

/** The id Vite would give a Node built-in, for a module that likewise only a server's runtime provides. */
export function browserExternalId(specifier: string) {
	return `${VITE_BROWSER_EXTERNAL}:${specifier}`;
}

/** A resolved id that stands in for a Node built-in, or for a file a package's "browser" field removes. */
export function isBrowserExternal(id: string) {
	return id === VITE_BROWSER_EXTERNAL || id.startsWith(`${VITE_BROWSER_EXTERNAL}:`);
}

/** Whether `id` is an env file Vite loads from `envDir` for the server: `.env` or `.env.<mode>[.local]`. */
export function isEnvFileIn(envDir: string | undefined, id: string) {
	if (envDir === undefined || id.startsWith('\0')) return false;
	const file = id.split('?', 1)[0]!;
	const name = basename(file);
	return dirname(file) === envDir && (name === '.env' || name.startsWith('.env.'));
}

/** What in a module's own code a browser cannot run: a Node-only global, or (in app code) a server env read. */
export function serverOnlyCodeIn(id: string, code: string, root: string | undefined): string | undefined {
	const module = NODE_GLOBAL_WORD.test(code) ? parsed(code) : undefined;
	if (!module) return undefined;
	const global = globalUsesIn(module, code)[0];
	if (global) return `uses \`${global.name}\`, a global only Node has`;
	const read = isAppModule(id, root) ? envReadsIn(module)[0] : undefined;
	return read ? `reads ${read.name === WHOLE_ENV ? WHOLE_ENV : `${WHOLE_ENV}.${read.name}`}` : undefined;
}

type GuardedEnvironment = {
	readonly name: string;
	readonly mode?: string;
	readonly config: {
		readonly consumer: string;
		readonly root: string;
	};
	readonly depsOptimizer?: { isOptimizedDepFile(id: string): boolean };
	readonly moduleGraph?: {
		getModuleById(id: string):
			| {
					readonly url: string;
					readonly importers: ReadonlySet<{
						readonly id: string | null;
						readonly staticImportedUrls?: ReadonlySet<string>;
					}>;
			  }
			| undefined;
	};
};

export function guardsEnvironment(environment: GuardedEnvironment) {
	return environment.config.consumer === 'client';
}

// The file a dev request names: a root-relative path or Vite's `/@fs/<absolute path>`.
function requestedFile(
	config: { readonly root: string; readonly base: string },
	url: string | undefined,
): string | undefined {
	if (!url) return undefined;
	let pathname: string;
	try {
		pathname = decodeURIComponent(new URL(url, 'http://dev.invalid').pathname);
	} catch {
		return undefined;
	}
	if (config.base !== '/' && pathname.startsWith(config.base))
		pathname = pathname.slice(config.base.length - 1);
	return pathname.startsWith('/@fs/')
		? normalize(pathname.slice('/@fs'.length))
		: join(config.root, pathname);
}

function devChain(environment: GuardedEnvironment, id: string): ChainLink[] {
	const graph = environment.moduleGraph;
	return importChain(
		{
			importers: (current) => {
				const module = graph?.getModuleById(current);
				const importers = [...(module?.importers ?? [])];
				// Vite also lists a module that only watches this file as an importer.
				const written = importers.filter((node) => node.staticImportedUrls?.has(module!.url));
				return {
					static: (written.length ? written : importers)
						.map((node) => node.id)
						.filter((importer): importer is string => !!importer),
					dynamic: [],
				};
			},
			isEntry: () => false,
		},
		id,
	);
}

// Rolldown's helper module: its Node-only helpers are emitted only for Node output.
const ROLLDOWN_RUNTIME = '\0rolldown/runtime.js';

// What the browser output keeps: each rendered module's exports, and the external modules its chunks import.
interface Kept {
	readonly exports: ReadonlyMap<string, readonly string[]>;
	readonly imports: ReadonlySet<string>;
}

type OutputBundle = Record<
	string,
	| {
			readonly type: 'chunk';
			readonly imports: readonly string[];
			readonly dynamicImports: readonly string[];
			readonly modules: Record<string, { readonly renderedExports: readonly string[] }>;
	  }
	| { readonly type: 'asset' }
>;

function keptIn(bundle: OutputBundle): Kept {
	const exports = new Map<string, readonly string[]>();
	const imports = new Set<string>();
	for (const output of Object.values(bundle)) {
		if (output.type !== 'chunk') continue;
		for (const id of [...output.imports, ...output.dynamicImports]) imports.add(id);
		for (const [id, module] of Object.entries(output.modules))
			exports.set(id, [...(exports.get(id) ?? []), ...module.renderedExports]);
	}
	return { exports, imports };
}

// The names a module's value module renders, for every importer that rewrote its sites to one.
function keptValues(kept: Kept, prefix: string) {
	const byImporter = new Map<string, string[]>();
	for (const [id, names] of kept.exports) {
		if (!id.startsWith(prefix) || names.length === 0) continue;
		const { importer } = valuesQuery(id);
		byImporter.set(importer, [...(byImporter.get(importer) ?? []), ...names]);
	}
	return byImporter;
}

interface Finding<Violation> {
	readonly violation: Violation;
	readonly kept: (kept: Kept) => boolean;
}

const always = () => true;

/**
 * Fails every browser build, worker bundle and dev request that reaches a Node built-in, a module
 * Vite would replace with an empty browser stand-in, or a global only Node has.
 */
export function browserNodeGuard(
	outputIsReplaced: () => boolean = () => false,
	showInPage?: (error: Error) => void,
): Plugin {
	let envDir: string | undefined;
	// Vite loads `.env` and `.env.<mode>[.local]` from envDir for the server; importing one ships its text.
	const isEnvFile = (id: string) => isEnvFileIn(envDir, id);
	const globalsByEnvironment = new Map<string, Finding<NodeInBrowserViolation>[]>();
	// A resolve is a question any plugin may ask; it counts once the module graph holds the import it answered.
	const resolvesByEnvironment = new Map<string, { violation: NodeInBrowserViolation; id: string }[]>();
	const standInsByEnvironment = new Map<string, Set<string>>();
	const findingsByEnvironment = new Map<
		string,
		{
			node: Finding<NodeInBrowserViolation>[];
			server: Finding<ServerInBrowserViolation>[];
			carriers: PlainExportCarriers;
		}
	>();
	const listIn = <Value>(map: Map<string, Value[]>, environment: string) => {
		const list = map.get(environment) ?? [];
		map.set(environment, list);
		return list;
	};
	const judgedImports = new Map<string, Set<string>>();
	let root = '';
	let base = '/';
	// The module each dev page's env read report names, by the name it is shown as.
	const envReaders = new Map<string, string>();
	let shownInPage = false;
	return {
		name: 'markless:browser-node-guard',
		enforce: 'pre',
		applyToEnvironment(environment) {
			return guardsEnvironment(environment as unknown as GuardedEnvironment);
		},
		configEnvironment(name, config) {
			const consumer = config.consumer ?? (name === 'client' ? 'client' : 'server');
			if (consumer !== 'client') return undefined;
			return {
				optimizeDeps: { rolldownOptions: { plugins: [optimizedDepsGuard(name, () => root)] } },
			};
		},
		configResolved(config) {
			root = config.root;
			base = config.base;
			envDir = config.envDir === false ? undefined : normalize(config.envDir ?? config.root);
		},
		config() {
			return { worker: { plugins: () => [browserNodeGuard()] } };
		},
		configureServer(server) {
			const reportPath = joinURL(server.config.base, SERVER_ENV_READ_PATH);
			const client = server.environments.client as unknown as GuardedEnvironment;
			server.middlewares.use((request, response, next) => {
				// Every request passes here, and an address such as `//` throws in URL, so only a report is parsed.
				if (!request.url?.startsWith(reportPath)) return next();
				const url = new URL(request.url, 'http://dev.invalid');
				if (url.pathname !== reportPath) return next();
				const from = url.searchParams.get('from') ?? '';
				const importer = envReaders.get(from);
				const name = url.searchParams.get('name');
				if (importer === undefined || !name) return next();
				const error = new BrowserRefusalError(
					serverInBrowser(
						client.name,
						[{ kind: 'server-env', importer, names: [name] }],
						(id) => devChain(client, id),
						root,
					),
					from,
				);
				server.config.logger.error(error.message, { timestamp: true });
				if (showInPage) {
					showInPage(error);
					shownInPage = true;
				}
				// The report needs no answer, and an error body would carry the server's own stack.
				response.statusCode = 204;
				response.end();
			});
			// The browser never needs an env file's text; any request for one fails the way a broken import does.
			server.middlewares.use(async (request, _response, next) => {
				const file = requestedFile(server.config, request.url);
				if (file === undefined || !isEnvFile(file)) return next();
				const found = await server.environments.client.pluginContainer
					.resolveId(file)
					.catch(() => null);
				if (!found) return next();
				next(
					new BrowserRefusalError(
						serverInBrowser(
							client.name,
							[{ kind: 'env-file', importer: file }],
							(id) => devChain(client, id),
							client.config.root,
						),
						file,
					),
				);
			});
			// A module the page asks for late answers with an error only the network panel shows, so the open page is told too.
			return () => {
				server.middlewares.use(
					(error: unknown, _request: unknown, _response: unknown, next: (error?: unknown) => void) => {
						if (error instanceof BrowserRefusalError && showInPage) {
							showInPage(error);
							shownInPage = true;
						}
						next(error);
					},
				);
			};
		},
		// The refused module never loaded, so an edit that repairs it would update nothing on the page that shows the error.
		hotUpdate() {
			if (!shownInPage) return;
			shownInPage = false;
			this.environment.hot.send({ type: 'full-reload' });
		},
		buildStart() {
			for (const map of [globalsByEnvironment, resolvesByEnvironment, standInsByEnvironment, findingsByEnvironment])
				map.delete(this.environment.name);
		},
		// Vite warns as it resolves a built-in; this guard decides at the end whether the page keeps it.
		onLog(_level, log) {
			if (log.plugin !== VITE_RESOLVE_PLUGIN) return undefined;
			for (const [specifier, importers] of judgedImports) {
				if (!log.message.includes(`"${specifier}"`)) continue;
				for (const importer of importers) if (log.message.includes(`"${importer}"`)) return false;
			}
			return undefined;
		},
		resolveId: {
			order: 'pre',
			filter: { id: [NODE_BUILTIN_SPECIFIER, SERVER_ENV_SPECIFIER_RE, NODE_GLOBAL_SPECIFIER_RE] },
			async handler(source, importer, options) {
				if (SERVER_ENV_SPECIFIER_RE.test(source) || NODE_GLOBAL_SPECIFIER_RE.test(source))
					return { id: `\0${source}`, moduleSideEffects: false };
				if (!importer) return null;
				if (this.environment.mode === 'build')
					judgedImports.set(source, (judgedImports.get(source) ?? new Set()).add(importer));
				if (options.custom?.[CALL_REACH_RESOLVE]) return null;
				const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
				if (!resolved) return null;
				const reachesNode =
					isBrowserExternal(resolved.id) ||
					(resolved.external !== false &&
						resolved.external !== undefined &&
						isNodeBuiltinSpecifier(resolved.id));
				if (!reachesNode) return resolved;
				const environment = this.environment as unknown as GuardedEnvironment;
				const violation = { kind: 'builtin', importer, specifier: source } as const;
				if (environment.mode === 'dev') {
					throw new BrowserRefusalError(
						nodeInBrowser(
							environment.name,
							[violation],
							(id) => devChain(environment, id),
							environment.config.root,
							noCarriers,
							browserRunSites(this),
						),
						importer,
					);
				}
				listIn(resolvesByEnvironment, environment.name).push({ violation, id: resolved.id });
				// The stand-in does nothing when loaded, so an import nothing uses leaves no trace in the output.
				return isBrowserExternal(resolved.id) ? { ...resolved, moduleSideEffects: false } : resolved;
			},
		},
		transform: {
			order: 'post',
			filter: { code: NODE_GLOBAL_WORD },
			handler(code, id) {
				if (id === ROLLDOWN_RUNTIME || isCSSRequest(id) || STRING_EXPORT_QUERY.test(id)) return null;
				const environment = this.environment as unknown as GuardedEnvironment;
				// A pre-bundled dependency's globals are checked by the build, which bundles it from source.
				if (environment.depsOptimizer?.isOptimizedDepFile(id)) return null;
				const module = parsed(code);
				if (!module) return null;
				const dev = environment.mode === 'dev';
				const sites = globalUseSites(module, code);
				if (sites.length > 0 && dev) {
					throw new BrowserRefusalError(
						nodeInBrowser(
							environment.name,
							sites.map((site) => ({ kind: 'global', importer: id, use: site.use }) as const),
							(target) => devChain(environment, target),
							environment.config.root,
							noCarriers,
							browserRunSites(this),
						),
						id,
					);
				}
				// CommonJS is bundled whole, so it keeps a use exactly when the module renders; a write to the global itself always counts.
				const commonJs =
					module.sourceType !== 'module' ||
					(module.imports.length === 0 &&
						module.exports.length === 0 &&
						(module.moduleFlags.usesModule || module.moduleFlags.usesExports));
				const rewritten = commonJs ? [] : sites.filter((site) => !site.write);
				for (const site of sites) {
					const violation = { kind: 'global', importer: id, use: site.use } as const;
					listIn(globalsByEnvironment, environment.name).push({
						violation,
						kept: rewritten.includes(site)
							? (kept) => keptValues(kept, NODE_GLOBAL_ID_PREFIX).get(id)?.includes(site.name) === true
							: site.write
								? always
								: (kept) => kept.exports.has(id),
					});
				}
				// A package may leave process.env to the app; the app's own reads must not survive tree-shaking.
				const reads = isAppModule(id, environment.config.root) ? envReadsIn(module) : [];
				if (rewritten.length === 0 && reads.length === 0) return null;
				const output = new RolldownMagicString(code);
				if (rewritten.length > 0)
					importValues(output, rewritten, NODE_GLOBAL_SPECIFIER, NODE_GLOBAL_LOCAL, id);
				if (reads.length > 0 && dev) {
					const from = displayId(id, root);
					envReaders.set(from, id);
					reportEnvReads(output, reads, from, joinURL(base, SERVER_ENV_READ_PATH));
				} else if (reads.length > 0) importValues(output, reads, SERVER_ENV_SPECIFIER, SERVER_ENV_LOCAL, id);
				return { code: output.toString(), map: output.generateMap({ hires: true }).toString() };
			},
		},
		load(id) {
			const environment = this.environment as unknown as GuardedEnvironment;
			if (id.startsWith(NODE_GLOBAL_ID_PREFIX) || id.startsWith(SERVER_ENV_ID_PREFIX))
				return { code: valuesModule(valuesQuery(id).names), moduleSideEffects: false };
			if (environment.mode === 'dev') return null;
			if (!isEnvFile(id)) return null;
			let standIns = standInsByEnvironment.get(environment.name);
			if (!standIns) standInsByEnvironment.set(environment.name, (standIns = new Set()));
			standIns.add(id);
			return { code: valuesModule(['default']), moduleSideEffects: false };
		},
		async buildEnd(error) {
			if (error) return;
			const environment = this.environment as unknown as GuardedEnvironment;
			const imported = (importer: string, id: string) => {
				const info = this.getModuleInfo(importer);
				return !!info && (info.importedIds.includes(id) || info.dynamicallyImportedIds.includes(id));
			};
			const inOutput = (id: string) => (kept: Kept) => kept.exports.has(id) || kept.imports.has(id);
			const node: Finding<NodeInBrowserViolation>[] = [
				...(resolvesByEnvironment.get(environment.name) ?? [])
					.filter(({ violation, id }) => imported(violation.importer, id))
					.map(({ violation, id }) => ({ violation, kept: inOutput(id) })),
				...(globalsByEnvironment.get(environment.name) ?? []),
			];
			const recorded = new Set(
				node.map(({ violation }) =>
					violation.kind === 'builtin' ? `${violation.importer}\0${violation.specifier}` : '',
				),
			);
			const explained = new Set(
				node.filter(({ violation }) => violation.kind === 'builtin').map(({ violation }) => violation.importer),
			);
			for (const importer of this.getModuleIds()) {
				const info = this.getModuleInfo(importer);
				for (const id of [...(info?.importedIds ?? []), ...(info?.dynamicallyImportedIds ?? [])]) {
					if (isNodeBuiltinSpecifier(id)) {
						if (!recorded.has(`${importer}\0${id}`))
							node.push({ violation: { kind: 'builtin', importer, specifier: id }, kept: inOutput(id) });
					} else if (isBrowserExternal(id) && !explained.has(importer)) {
						node.push({ violation: { kind: 'browser-field', importer }, kept: always });
					}
				}
			}

			const graph = importerGraph(this);
			const standIns = standInsByEnvironment.get(environment.name) ?? new Set<string>();
			// An env file loaded as its stand-in counts when the page keeps its text; one loaded as itself counts by being in the graph.
			const server: Finding<ServerInBrowserViolation>[] = [];
			for (const id of this.getModuleIds()) {
				if (!isEnvFile(id)) continue;
				const { static: staticImporters, dynamic } = graph.importers(id);
				if (staticImporters.length + dynamic.length === 0) continue;
				server.push({
					violation: { kind: 'env-file', importer: id },
					kept: (kept) => !standIns.has(id) || (kept.exports.get(id)?.length ?? 0) > 0,
				});
			}
			// A compiled `.tsui` module names the imports its plain exports reach; a refusal names those exports.
			const carriedBy = new Map<string, readonly string[]>();
			for (const id of this.getModuleIds()) {
				const meta = this.getModuleInfo(id)?.meta as
					| { readonly [PLAIN_EXPORT_IMPORTS_META]?: PlainExportImports }
					| undefined;
				for (const { source, exportNames } of meta?.[PLAIN_EXPORT_IMPORTS_META] ?? []) {
					carriedBy.set(`${id}\0${source}`, exportNames);
					if (isNodeBuiltinSpecifier(source)) continue;
					const resolved = await this.resolve(source, id, { skipSelf: true });
					if (resolved) carriedBy.set(`${id}\0${resolved.id}`, exportNames);
				}
			}
			findingsByEnvironment.set(environment.name, {
				node,
				server,
				carriers: (importer, imported) => carriedBy.get(`${importer}\0${imported}`) ?? [],
			});
		},
		generateBundle(_, bundle) {
			if (outputIsReplaced()) return;
			const environment = this.environment as unknown as GuardedEnvironment;
			const kept = keptIn(bundle as unknown as OutputBundle);
			const graph = importerGraph(this);
			const chainOf = (id: string) => importChain(graph, id);
			const findings = findingsByEnvironment.get(environment.name);
			const carriers = findings?.carriers ?? noCarriers;
			const sites = browserRunSites(this);
			const server = (findings?.server ?? []).filter((finding) => finding.kept(kept));
			if (server.length > 0)
				this.error(
					serverInBrowserMessage(
						environment.name,
						server.map((finding) => finding.violation),
						chainOf,
						environment.config.root,
						carriers,
						sites,
					),
				);
			const node = (findings?.node ?? []).filter((finding) => finding.kept(kept));
			if (node.length > 0)
				this.error(
					nodeInBrowserMessage(
						environment.name,
						node.map((finding) => finding.violation),
						chainOf,
						environment.config.root,
						carriers,
						sites,
					),
				);
			const reads: ServerInBrowserViolation[] = [...keptValues(kept, SERVER_ENV_ID_PREFIX)].map(
				([importer, names]) => ({ kind: 'server-env', importer, names }),
			);
			if (reads.length > 0)
				this.error(
					serverInBrowserMessage(environment.name, reads, chainOf, environment.config.root, carriers, sites),
				);
		},
	};
}

type ModuleGraphContext = {
	getModuleInfo(id: string): {
		readonly importers: readonly string[];
		readonly dynamicImporters: readonly string[];
		readonly isEntry: boolean;
	} | null;
};

function importerGraph(context: ModuleGraphContext): ImporterGraph {
	return {
		importers: (id) => {
			const info = context.getModuleInfo(id);
			return { static: info?.importers ?? [], dynamic: info?.dynamicImporters ?? [] };
		},
		isEntry: (id) => context.getModuleInfo(id)?.isEntry === true,
	};
}

/** The dev dependency optimizer's half: a pre-bundled package that reaches a Node built-in fails too. */
function optimizedDepsGuard(environment: string, root: () => string) {
	return {
		name: 'markless:browser-node-guard-deps',
		buildEnd(this: {
			getModuleIds(): IterableIterator<string>;
			getModuleInfo(id: string): {
				readonly importers: readonly string[];
				readonly dynamicImporters: readonly string[];
				readonly isEntry: boolean;
			} | null;
			error(message: string): never;
		}, error?: Error) {
			if (error) return;
			const violations: NodeInBrowserViolation[] = [];
			for (const id of this.getModuleIds()) {
				const specifier = id.startsWith(OPTIMIZER_BROWSER_EXTERNAL)
					? id.slice(OPTIMIZER_BROWSER_EXTERNAL.length)
					: undefined;
				if (specifier === undefined && id !== VITE_BROWSER_EXTERNAL) continue;
				for (const importer of this.getModuleInfo(id)?.importers ?? []) {
					violations.push(
						specifier === undefined
							? { kind: 'browser-field', importer }
							: { kind: 'builtin', importer, specifier },
					);
				}
			}
			if (violations.length === 0) return;
			const graph: ImporterGraph = {
				importers: (id) => {
					const info = this.getModuleInfo(id);
					return { static: info?.importers ?? [], dynamic: info?.dynamicImporters ?? [] };
				},
				isEntry: (id) => this.getModuleInfo(id)?.isEntry === true,
			};
			this.error(
				nodeInBrowserMessage(environment, violations, (id) => importChain(graph, id), root()),
			);
		},
	};
}
