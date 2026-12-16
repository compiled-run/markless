import { statSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { RolldownMagicString } from 'rolldown';
import { isCSSRequest, type Plugin } from 'vite';
import { basename, dirname, join, normalize, relative } from 'pathe';
import { BindingFlags, parse, type Reference, type SourceFile as Module } from 'yuku';
import { testProvesGlobalPresent } from '@markless/compiler';
import { isAppModule } from '../build/byte-attribution.ts';
import { CALL_REACH_RESOLVE } from '../hooks/call-reach.ts';
import { MARKLESS_VIRTUAL_PREFIX } from '../transform.ts';
import { STRING_EXPORT_QUERY } from '../virtual-ids.ts';

export const NODE_IN_BROWSER_ERROR = 'MARKLESS_NODE_IN_BROWSER';

// Vite resolves a Node built-in, or a file a package's "browser" field maps to false, to this id in a browser build.
const VITE_BROWSER_EXTERNAL = '__vite-browser-external';
// The dependency optimizer names a browser-externalized built-in `browser-external:<specifier>`.
const OPTIMIZER_BROWSER_EXTERNAL = 'browser-external:';

const builtinNames = builtinModules.filter((name) => !name.includes(':'));
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Specifiers that name a Node built-in: `node:*`, `bun:*`, or a bare built-in and its subpaths. */
export const NODE_BUILTIN_SPECIFIER = new RegExp(
	`^(?:node:|bun:|(?:${builtinNames.map(escape).join('|')})(?:/|$))`,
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

type AstNode = { readonly type: string; readonly start: number; readonly end: number } & Record<
	string,
	unknown
>;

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

function contains(outer: AstNode | undefined, inner: AstNode) {
	return !!outer && outer.start <= inner.start && inner.end <= outer.end;
}

function hasTypeof(module: Module, within: AstNode, name: string) {
	return module.references.some((reference) => {
		if (reference.binding !== null) return false;
		const node = reference.node as unknown as AstNode;
		if (reference.name !== name || !contains(within, node)) return false;
		const parent = module.parentOf(reference.node) as unknown as AstNode | null;
		return parent?.type === 'UnaryExpression' && parent.operator === 'typeof';
	});
}

const NOT_A_FLAG =
	BindingFlags.Parameter | BindingFlags.CatchVariable | BindingFlags.Import | BindingFlags.Exported;

// A local variable declared once, never written after its initialiser, which tests `typeof name`.
function isTypeofFlag(module: Module, identifier: AstNode, name: string) {
	const binding = module.referenceOf(identifier as never)?.binding;
	if (!binding || !binding.has(BindingFlags.Variable) || binding.has(NOT_A_FLAG)) return false;
	if (binding.declarations.length !== 1 || binding.references.some((reference) => reference.isWrite)) return false;
	const declarator = module.parentOf(binding.declarations[0]!) as unknown as AstNode | null;
	if (declarator?.type !== 'VariableDeclarator' || declarator.id !== binding.declarations[0]) return false;
	const init = declarator.init as AstNode | null;
	return !!init && hasTypeof(module, init, name);
}

// The identifiers a test reads directly or through `&&`, `||`, `!` and parentheses.
function* testOperands(test: AstNode): Generator<AstNode> {
	if (test.type === 'Identifier') yield test;
	else if (test.type === 'LogicalExpression' && test.operator !== '??') {
		yield* testOperands(test.left as AstNode);
		yield* testOperands(test.right as AstNode);
	} else if (test.type === 'UnaryExpression' && test.operator === '!') yield* testOperands(test.argument as AstNode);
	else if (test.type === 'ParenthesizedExpression') yield* testOperands(test.expression as AstNode);
}

// `typeof X` anywhere in `test`, or held in a never-reassigned flag `test` reads, so a branch that runs only where X exists counts as guarded.
function testsTypeof(module: Module, test: AstNode | undefined, name: string) {
	if (!test) return false;
	if (hasTypeof(module, test, name)) return true;
	for (const operand of testOperands(test)) if (isTypeofFlag(module, operand, name)) return true;
	return false;
}

const provesPresent = (module: Module, test: AstNode, name: string, outcome: boolean) =>
	testProvesGlobalPresent(module, test as never, name, outcome);

function allowedUse(module: Module, reference: Reference) {
	const parent = module.parentOf(reference.node) as unknown as AstNode | null;
	const name = reference.name;
	if (
		name === 'process' &&
		parent?.type === 'MemberExpression' &&
		parent.object === reference.node &&
		!parent.computed &&
		(parent.property as AstNode & { name?: string }).name === 'env'
	)
		return true;
	// A bundler-resolved `require("x")`: the import rule judges what it reaches.
	if (
		name === 'require' &&
		parent?.type === 'CallExpression' &&
		parent.callee === reference.node &&
		(parent.arguments as AstNode[]).length === 1 &&
		(parent.arguments as AstNode[])[0]!.type === 'Literal' &&
		typeof (parent.arguments as Array<AstNode & { value?: unknown }>)[0]!.value === 'string'
	)
		return true;
	return guardedUse(module, reference);
}

// `typeof X`, or a branch that runs only where X exists.
function guardedUse(module: Module, reference: Reference) {
	const node = reference.node as unknown as AstNode;
	const parent = module.parentOf(reference.node) as unknown as AstNode | null;
	if (parent?.type === 'UnaryExpression' && parent.operator === 'typeof') return true;
	const name = reference.name;
	for (const ancestor of module.ancestors(reference.node) as Iterable<AstNode>) {
		if (ancestor === node) continue;
		if (
			(ancestor.type === 'ConditionalExpression' || ancestor.type === 'IfStatement') &&
			!contains(ancestor.test as AstNode, node) &&
			((contains(ancestor.consequent as AstNode, node) &&
				provesPresent(module, ancestor.test as AstNode, name, true)) ||
				(contains((ancestor.alternate as AstNode | null) ?? undefined, node) &&
					provesPresent(module, ancestor.test as AstNode, name, false)))
		)
			return true;
		if (
			ancestor.type === 'LogicalExpression' &&
			contains(ancestor.right as AstNode, node) &&
			(ancestor.operator === '&&' || ancestor.operator === '||') &&
			provesPresent(module, ancestor.left as AstNode, name, ancestor.operator === '&&')
		)
			return true;
		if (
			(ancestor.type === 'ConditionalExpression' || ancestor.type === 'IfStatement') &&
			!contains(ancestor.test as AstNode, node) &&
			testsTypeof(module, ancestor.test as AstNode, name)
		)
			return true;
		if (
			ancestor.type === 'LogicalExpression' &&
			contains(ancestor.right as AstNode, node) &&
			testsTypeof(module, ancestor.left as AstNode, name)
		)
			return true;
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

function globalUsesIn(module: Module, code: string): NodeGlobalUse[] {
	const uses: NodeGlobalUse[] = [];
	for (const reference of module.references) {
		if (reference.binding !== null) continue;
		if (!(NODE_ONLY_GLOBALS as readonly string[]).includes(reference.name)) continue;
		if (reference.inTypePosition) continue;
		if (allowedUse(module, reference)) continue;
		const node = reference.node as unknown as AstNode;
		uses.push({ name: reference.name, ...lineAndColumn(code, node.start) });
	}
	return uses;
}

export const SERVER_IN_BROWSER_ERROR = 'MARKLESS_SERVER_IN_BROWSER';

const WHOLE_ENV = 'process.env';
const SERVER_ENV_SPECIFIER = 'virtual:markless-server-env';
const SERVER_ENV_ID_PREFIX = `\0${SERVER_ENV_SPECIFIER}?`;
const SERVER_ENV_SPECIFIER_RE = /^virtual:markless-server-env\?/;
const SERVER_ENV_LOCAL = '__marklessServerEnv';

export interface ServerEnvRead {
	/** The variable read, or `process.env` for the whole object or a computed key. */
	readonly name: string;
	readonly start: number;
	readonly end: number;
}

function isWriteTarget(module: Module, node: AstNode) {
	const parent = module.parentOf(node as never) as unknown as AstNode | null;
	if (parent?.type === 'AssignmentExpression') return parent.left === node;
	if (parent?.type === 'UpdateExpression') return true;
	return parent?.type === 'UnaryExpression' && parent.operator === 'delete';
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
		const env = module.parentOf(reference.node) as unknown as AstNode | null;
		if (env?.type !== 'MemberExpression' || env.object !== reference.node || env.computed)
			continue;
		if ((env.property as AstNode & { name?: string }).name !== 'env') continue;
		if (guardedUse(module, reference)) continue;
		const member = module.parentOf(env as never) as unknown as AstNode | null;
		const named =
			member?.type === 'MemberExpression' && member.object === env && !member.computed
				? (member.property as AstNode & { name?: string }).name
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
	return `${SERVER_ENV_SPECIFIER}?${new URLSearchParams({ from: importer, names: names.join(',') })}`;
}

function serverEnvQuery(id: string) {
	const query = new URLSearchParams(id.slice(SERVER_ENV_ID_PREFIX.length));
	return { importer: query.get('from') ?? '', names: (query.get('names') ?? '').split(',') };
}

// The browser build reads each env value from a module of its own, so tree-shaking tells which reads the page keeps; dev calls it, and the call throws.
function withServerEnvImports(code: string, id: string, reads: readonly ServerEnvRead[], dev: boolean) {
	const names = [...new Set(reads.map((read) => read.name))];
	const output = new RolldownMagicString(code);
	for (const read of reads)
		output.overwrite(
			read.start,
			read.end,
			`${SERVER_ENV_LOCAL}${names.indexOf(read.name)}${dev ? '()' : ''}`,
		);
	const bindings = names.map(
		(name, index) => `${JSON.stringify(name)} as ${SERVER_ENV_LOCAL}${index}`,
	);
	output.prepend(
		`import { ${bindings.join(', ')} } from ${JSON.stringify(serverEnvSpecifier(id, names))};\n`,
	);
	return { code: output.toString(), map: output.generateMap({ hires: true }).toString() };
}

// Each export holds a value no constant folding sees through, so a read the browser keeps names its export.
function serverEnvModule(id: string) {
	const { names } = serverEnvQuery(id);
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
	| { readonly kind: 'server-only'; readonly importer: string }
	| { readonly kind: 'env-file'; readonly importer: string }
	| { readonly kind: 'server-env'; readonly importer: string; readonly names: readonly string[] };

function describeServerFinding(violation: ServerInBrowserViolation) {
	switch (violation.kind) {
		case 'server-only':
			return 'is server-only: it sits in a server/, api/ or middleware/ folder';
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

/** The error a browser build fails with: each import chain once, what its last module does, then how to fix it. */
export function nodeInBrowserMessage(
	environment: string,
	violations: readonly NodeInBrowserViolation[],
	chainOf: (id: string) => readonly ChainLink[],
	root: string,
): string {
	const byImporter = new Map<string, NodeInBrowserViolation[]>();
	for (const violation of violations) {
		const list = byImporter.get(violation.importer) ?? [];
		list.push(violation);
		byImporter.set(violation.importer, list);
	}
	const sections = [...byImporter].map(([importer, findings]) => {
		const lines = chainOf(importer).map((link, index) => {
			const arrow = index === 0 ? '  ' : link.dynamic ? '  → import() ' : '  → ';
			return `${arrow}${displayId(link.id, root)}`;
		});
		// Imports resolve concurrently, so findings are ordered by what they name, not by when they were recorded.
		const described = [...new Set(findings.toSorted(compareFindings).map(describeFinding))];
		return [...lines, ...described.map((finding) => `      ${finding}`)].join('\n');
	});
	return [
		`${NODE_IN_BROWSER_ERROR}: Node-only code is reachable from the browser build ("${environment}").`,
		'',
		sections.join('\n\n'),
		'',
		'A browser cannot run Node code: Vite would ship an empty stand-in that breaks when it is used.',
		'Fix: move what the browser side needs (a constant, a type, a pure function) into a module that imports nothing from Node, and import that module instead. Keep Node work in server-only files.',
	].join('\n');
}

/** The error a browser build fails with when it holds a server-only module or reads a server env value. */
export function serverInBrowserMessage(
	environment: string,
	violations: readonly ServerInBrowserViolation[],
	chainOf: (id: string) => readonly ChainLink[],
	root: string,
): string {
	const sections = violations.map((violation) => {
		const lines = chainOf(violation.importer).map((link, index) => {
			const arrow = index === 0 ? '  ' : link.dynamic ? '  → import() ' : '  → ';
			return `${arrow}${displayId(link.id, root)}`;
		});
		return [...lines, `      ${describeServerFinding(violation)}`].join('\n');
	});
	return [
		`${SERVER_IN_BROWSER_ERROR}: server-only code or a server env value is reachable from the browser build ("${environment}").`,
		'',
		sections.join('\n\n'),
		'',
		'The browser would run server code without the server: its env values are undefined there, and its source ships to every visitor.',
		'Fix: inside `if (import.meta.env.SSR)`, load server code with `await import(...)`; in the browser half, fetch an API route that calls it.',
	].join('\n');
}

function isBrowserExternal(id: string) {
	return id === VITE_BROWSER_EXTERNAL || id.startsWith(`${VITE_BROWSER_EXTERNAL}:`);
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
		getModuleById(id: string): { readonly importers: ReadonlySet<{ readonly id: string | null }> } | undefined;
	};
};

export function guardsEnvironment(environment: GuardedEnvironment) {
	return environment.config.consumer === 'client';
}

// The existing file a dev request names: a root-relative path or Vite's `/@fs/<absolute path>`.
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
	const file = pathname.startsWith('/@fs/')
		? normalize(pathname.slice('/@fs'.length))
		: join(config.root, pathname);
	return statSync(file, { throwIfNoEntry: false })?.isFile() ? file : undefined;
}

function devChain(environment: GuardedEnvironment, id: string): ChainLink[] {
	const graph = environment.moduleGraph;
	return importChain(
		{
			importers: (current) => ({
				static: [...(graph?.getModuleById(current)?.importers ?? [])]
					.map((node) => node.id)
					.filter((importer): importer is string => !!importer),
				dynamic: [],
			}),
			isEntry: () => false,
		},
		id,
	);
}

// Rolldown's helper module: its Node-only helpers are emitted only for Node output.
const ROLLDOWN_RUNTIME = '\0rolldown/runtime.js';

/**
 * Fails every browser build, worker bundle and dev request that reaches a Node built-in, a module
 * Vite would replace with an empty browser stand-in, or a global only Node has.
 */
export function browserNodeGuard(
	declared: { isServerOnly: (id: string) => boolean } = { isServerOnly: () => false },
): Plugin & {
	api: { declareServerOnlyModules(isServerOnly: (id: string) => boolean): void };
} {
	const isServerOnly = (id: string) => declared.isServerOnly(id);
	let envDir: string | undefined;
	// Vite loads `.env` and `.env.<mode>[.local]` from envDir for the server; importing one ships its text.
	const isEnvFile = (id: string) => {
		if (envDir === undefined || id.startsWith('\0')) return false;
		const file = id.split('?', 1)[0]!;
		const name = basename(file);
		return dirname(file) === envDir && (name === '.env' || name.startsWith('.env.'));
	};
	const violationsByEnvironment = new Map<string, NodeInBrowserViolation[]>();
	// A resolve is a question any plugin may ask; it counts once the module graph holds the import it answered.
	const resolvesByEnvironment = new Map<string, { violation: NodeInBrowserViolation; id: string }[]>();
	const record = (environment: string, violation: NodeInBrowserViolation) => {
		const list = violationsByEnvironment.get(environment) ?? [];
		list.push(violation);
		violationsByEnvironment.set(environment, list);
	};
	let root = '';
	return {
		name: 'markless:browser-node-guard',
		enforce: 'pre',
		api: {
			/** A host plugin names the modules only its server may load, such as its api/ and server/ folders. */
			declareServerOnlyModules(isServerOnly: (id: string) => boolean) {
				declared.isServerOnly = isServerOnly;
			},
		},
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
			envDir = config.envDir === false ? undefined : normalize(config.envDir ?? config.root);
		},
		config() {
			return { worker: { plugins: () => [browserNodeGuard(declared)] } };
		},
		configureServer(server) {
			// The browser never needs a server-only file's source; any request for one fails the way a broken import does.
			server.middlewares.use((request, _response, next) => {
				const file = requestedFile(server.config, request.url);
				if (file === undefined) return next();
				const kind = isEnvFile(file) ? 'env-file' : isServerOnly(file) ? 'server-only' : undefined;
				if (!kind) return next();
				const environment = server.environments.client as unknown as GuardedEnvironment;
				next(
					new Error(
						serverInBrowserMessage(
							environment.name,
							[{ kind, importer: file }],
							(id) => devChain(environment, id),
							environment.config.root,
						),
					),
				);
			});
		},
		buildStart() {
			violationsByEnvironment.delete(this.environment.name);
			resolvesByEnvironment.delete(this.environment.name);
		},
		resolveId: {
			order: 'pre',
			filter: { id: [NODE_BUILTIN_SPECIFIER, SERVER_ENV_SPECIFIER_RE] },
			async handler(source, importer, options) {
				if (SERVER_ENV_SPECIFIER_RE.test(source))
					return { id: `\0${source}`, moduleSideEffects: false };
				if (!importer || options.custom?.[CALL_REACH_RESOLVE]) return null;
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
					throw new Error(
						nodeInBrowserMessage(
							environment.name,
							[violation],
							(id) => devChain(environment, id),
							environment.config.root,
						),
					);
				}
				const resolves = resolvesByEnvironment.get(environment.name) ?? [];
				resolves.push({ violation, id: resolved.id });
				resolvesByEnvironment.set(environment.name, resolves);
				return resolved;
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
				const violations = globalUsesIn(module, code).map(
					(use) => ({ kind: 'global', importer: id, use }) as const,
				);
				if (violations.length > 0 && environment.mode === 'dev') {
					throw new Error(
						nodeInBrowserMessage(
							environment.name,
							violations,
							(target) => devChain(environment, target),
							environment.config.root,
						),
					);
				}
				for (const violation of violations) record(environment.name, violation);
				// A package may leave process.env to the app; the app's own reads must not survive tree-shaking.
				if (!isAppModule(id, environment.config.root)) return null;
				const reads = envReadsIn(module);
				return reads.length === 0
					? null
					: withServerEnvImports(code, id, reads, environment.mode === 'dev');
			},
		},
		load: {
			filter: { id: /^\0virtual:markless-server-env\?/ },
			handler(id) {
				const environment = this.environment as unknown as GuardedEnvironment;
				if (environment.mode !== 'dev') return { code: serverEnvModule(id), moduleSideEffects: false };
				// Dev does not tree-shake, so a read reports when the browser performs it.
				const { importer, names } = serverEnvQuery(id);
				const failures = names.map((name, index) => {
					const message = serverInBrowserMessage(
						environment.name,
						[{ kind: 'server-env', importer, names: [name] }],
						(target) => devChain(environment, target),
						environment.config.root,
					);
					return `const v${index} = () => { throw new Error(${JSON.stringify(message)}); };\nexport { v${index} as ${JSON.stringify(name)} };`;
				});
				return { code: failures.join('\n'), moduleSideEffects: false };
			},
		},
		buildEnd(error) {
			if (error) return;
			const environment = this.environment as unknown as GuardedEnvironment;
			const imported = (importer: string, id: string) => {
				const info = this.getModuleInfo(importer);
				return !!info && (info.importedIds.includes(id) || info.dynamicallyImportedIds.includes(id));
			};
			const violations = [
				...(resolvesByEnvironment.get(environment.name) ?? [])
					.filter(({ violation, id }) => imported(violation.importer, id))
					.map(({ violation }) => violation),
				...(violationsByEnvironment.get(environment.name) ?? []),
			];
			violationsByEnvironment.delete(environment.name);
			resolvesByEnvironment.delete(environment.name);
			const graph = importerGraph(this);
			// Only the first server-only module on each path: what it imports is the server's business.
			const serverOnly: ServerInBrowserViolation[] = [];
			for (const id of this.getModuleIds()) {
				const kind = isEnvFile(id) ? 'env-file' : isServerOnly(id) ? 'server-only' : undefined;
				if (!kind) continue;
				const { static: staticImporters, dynamic } = graph.importers(id);
				if ([...staticImporters, ...dynamic].some((importer) => !isServerOnly(importer)))
					serverOnly.push({ kind, importer: id });
			}
			if (serverOnly.length > 0)
				this.error(
					serverInBrowserMessage(
						environment.name,
						serverOnly,
						(id) => importChain(graph, id),
						environment.config.root,
					),
				);

			const recorded = new Set(
				violations.map((violation) =>
					violation.kind === 'builtin' ? `${violation.importer}\0${violation.specifier}` : '',
				),
			);
			const explained = new Set(
				violations.filter((violation) => violation.kind === 'builtin').map((violation) => violation.importer),
			);
			for (const importer of this.getModuleIds()) {
				const info = this.getModuleInfo(importer);
				for (const id of [...(info?.importedIds ?? []), ...(info?.dynamicallyImportedIds ?? [])]) {
					if (isNodeBuiltinSpecifier(id)) {
						if (!recorded.has(`${importer}\0${id}`))
							violations.push({ kind: 'builtin', importer, specifier: id });
					} else if (isBrowserExternal(id) && !explained.has(importer)) {
						violations.push({ kind: 'browser-field', importer });
					}
				}
			}
			if (violations.length === 0) return;
			this.error(
				nodeInBrowserMessage(
					environment.name,
					violations,
					(id) => importChain(graph, id),
					environment.config.root,
				),
			);
		},
		generateBundle(_, bundle) {
			const reads: ServerInBrowserViolation[] = [];
			for (const output of Object.values(bundle)) {
				if (output.type !== 'chunk') continue;
				for (const [id, module] of Object.entries(output.modules)) {
					if (!id.startsWith(SERVER_ENV_ID_PREFIX) || module.renderedExports.length === 0)
						continue;
					const { importer } = serverEnvQuery(id);
					reads.push({ kind: 'server-env', importer, names: module.renderedExports });
				}
			}
			if (reads.length === 0) return;
			const environment = this.environment as unknown as GuardedEnvironment;
			const graph = importerGraph(this);
			this.error(
				serverInBrowserMessage(
					environment.name,
					reads,
					(id) => importChain(graph, id),
					environment.config.root,
				),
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
