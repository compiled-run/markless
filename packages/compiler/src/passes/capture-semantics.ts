import {
	walk,
	type BinaryExpression,
	type CallExpression,
	type ChainExpression,
	type Expression,
	type MemberExpression,
	type NewExpression,
	type Node,
} from '@markless/yuku/yuku';
import { is, type Wrapper } from '@markless/yuku/yuku/utils';
import { isFunctionNode, staticKey } from '../ast/nodes.ts';
import { analyzeModule, findAll, unresolvedReferences, type AnalyzedModule as Module } from '../js-ast.ts';
import { createSourceMemo } from './semantic-graph/shared-ast.ts';

// Capture analysis asks two factual questions about an emitted symbol source:
// which names it reads without binding them itself, and which expressions it
// calls. Both are scope/binding questions, so they are answered by running the
// source through the yuku analyzer and reading its resolved reference table
// rather than by scanning the source text.

// The analyzer wants a module, and emitted symbol sources are expressions, so
// each source is wrapped in a declaration before analysis. The declarator name
// only has to avoid colliding with an authored binding.
const SYMBOL_SOURCE_PREFIX = 'const __marklessCaptureSource = ';

// Emitted symbol sources come from TSUI component bodies, so they may still
// carry TypeScript syntax such as `as` casts and annotated parameters.
const SYMBOL_SOURCE_PATH = 'markless-capture-source.ts';

export type SymbolSourceSemantics = {
	/**
	 * Names the source reads at runtime without declaring them anywhere inside
	 * itself. A name the source binds — a parameter, a declaration at any depth,
	 * a catch variable — is not free, so it never counts as a capture. Names in
	 * type positions are erased before the browser sees them and are excluded.
	 */
	readonly freeNames: ReadonlySet<string>;
	/**
	 * True when the source carried code the analyzer could not read, so
	 * `freeNames` is empty for lack of an answer rather than because the source
	 * closes over nothing. Callers must treat this as "captures unknown" and stay
	 * fail-closed; an empty `freeNames` alone cannot tell the two apart, and
	 * reading it as "no captures" silently drops every capture diagnostic the
	 * source deserved. A symbol kind that carries no source at all is not a
	 * failure: there is nothing to analyze and nothing to capture.
	 */
	readonly analysisFailed: boolean;
	/**
	 * True when `expression` appears in callee position anywhere in the source,
	 * including inside nested functions. Compared by source text so a member
	 * expression such as `props.onSelect` matches the read it came from.
	 */
	invokes(expression: string): boolean;
	/** True when `expression` is passed as it stands to a call, whose callee may call it. */
	passesToCall(expression: string): boolean;
	/**
	 * The property names `name` is read through when every free use of it is a
	 * static member read (`props.title`, `props['title']`), or null when any use
	 * passes, spreads, writes or indexes it dynamically.
	 */
	staticMemberKeys(name: string): ReadonlySet<string> | null;
	/** The source with nested functions blanked out: what runs on its own turn. Absent when the source is not an analyzable function. */
	readonly ownTurnSource?: string;
	/** The source with these free names spelled another way; undefined when it cannot be analyzed. */
	renamed(names: ReadonlyMap<string, string>): string | undefined;
	/**
	 * The first use of the free name `name` (or of `name.key`, when `name` is a whole props object) that is
	 * not provably safe while its value is undefined: a call or member read no `?.` or guard protects, or any
	 * use outside the positions that only test or hand on the value. Null when every use is safe.
	 */
	absentUse(name: string, key?: string): AbsentUse | null;
	/** The root name and static keys of a source that is one member chain (`item.name`, `props['item']`), or null. */
	readonly memberChain: { readonly root: string; readonly keys: ReadonlyArray<string> } | null;
};

export type AbsentUse = {
	readonly kind: 'call' | 'member' | 'use';
	/** The code that would throw, as written. */
	readonly source: string;
	/** Where that code starts in the analyzed source. */
	readonly offset: number;
};

/**
 * Analyzing a source is native work, and capture analysis asks about the same
 * symbol source once per component-local binding. This keeps one analysis per
 * distinct source for the life of a single pass run; create a fresh reader per
 * `analyzeCaptures` call so nothing is retained between compilations.
 */
export type SymbolSourceSemanticsReader = {
	read(source: string): SymbolSourceSemantics;
};

export function createSymbolSourceSemanticsReader(): SymbolSourceSemanticsReader {
	const analyzed = new Map<string, SymbolSourceSemantics>();

	return {
		read(source) {
			const cached = analyzed.get(source);
			if (cached) return cached;

			const semantics = symbolSourceSemantics(source);
			analyzed.set(source, semantics);

			return semantics;
		},
	};
}

// A source the analyzer cannot parse carries no queryable semantics. Reporting
// nothing keeps an unparsable source from inventing captures or invocations,
// which is what the pass did before it had a semantic substrate - but the empty
// answer is flagged as a failure so callers refuse rather than read it as proof
// that the source captures nothing.
const UNANALYZABLE_SOURCE: SymbolSourceSemantics = {
	freeNames: new Set(),
	analysisFailed: true,
	invokes: () => false,
	passesToCall: () => false,
	staticMemberKeys: () => null,
	renamed: () => undefined,
	absentUse: (name) => ({ kind: 'use', source: name, offset: 0 }),
	memberChain: null,
};

// Several symbol kinds (`async-boundary-update`, `branch-update`) carry no
// source text at all. There is nothing to analyze and nothing to capture, so an
// empty answer here is the true answer, not a failed reading of one.
const SOURCELESS_SYMBOL: SymbolSourceSemantics = {
	freeNames: new Set(),
	analysisFailed: false,
	invokes: () => false,
	passesToCall: () => false,
	staticMemberKeys: () => new Set(),
	renamed: () => '',
	absentUse: () => null,
	memberChain: null,
};

function symbolSourceSemantics(source: string): SymbolSourceSemantics {
	if (source.trim() === '') return SOURCELESS_SYMBOL;

	const module = analyzeSymbolSource(source);
	if (!module) return UNANALYZABLE_SOURCE;

	const value = symbolValue(module);
	const { callees: calleeSources, passed: argumentSources } = callSourceText(module);
	const absentUses = new Map<string, AbsentUse | null>();

	return {
		freeNames: freeValueNames(module),
		analysisFailed: false,
		invokes: (expression) => calleeSources.has(expression),
		passesToCall: (expression) => argumentSources.has(expression),
		staticMemberKeys: (name) => staticMemberKeys(module, name),
		ownTurnSource: ownTurnSource(module, value, source),
		renamed: (names) => renamedSource(module, source, names),
		absentUse(name, key) {
			const cacheKey = `${name}\0${key ?? ''}`;
			if (!absentUses.has(cacheKey)) absentUses.set(cacheKey, firstAbsentUse(module, name, key));
			return absentUses.get(cacheKey)!;
		},
		memberChain: memberChain(value),
	};
}

/** The symbol's own expression: what the wrapping declaration is set to. */
function symbolValue({ program }: Module): Expression | null {
	const [statement] = program.body;
	return statement?.type === 'VariableDeclaration' ? statement.declarations[0].init : null;
}

function renamedSource(module: Module, source: string, names: ReadonlyMap<string, string>): string {
	const edits = new Map<number, { readonly end: number; readonly text: string }>();
	for (const reference of unresolvedReferences(module)) {
		const name = reference.inTypePosition ? undefined : names.get(reference.name);
		if (!name) continue;
		const { start, end } = reference.node;
		const parent = module.parentOf(reference.node);
		const shorthand = parent?.type === 'Property' && parent.shorthand;
		edits.set(start - SYMBOL_SOURCE_PREFIX.length, {
			end: end - SYMBOL_SOURCE_PREFIX.length,
			text: shorthand ? `${reference.name}: ${name}` : name,
		});
	}
	let renamed = source;
	for (const [start, { end, text }] of [...edits].sort(([left], [right]) => right - left))
		renamed = renamed.slice(0, start) + text + renamed.slice(end);
	return renamed;
}

const FUNCTION_NODES = ['ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration'] as const;

function ownTurnSource(module: Module, outer: Expression | null, source: string): string | undefined {
	if (!isFunctionNode(outer)) return undefined;
	let own = module.source;
	for (const nested of findAll(module.program, FUNCTION_NODES)) {
		if (nested.start <= outer.start || nested.end > outer.end) continue;
		own = own.slice(0, nested.start) + ' '.repeat(nested.end - nested.start) + own.slice(nested.end);
	}
	return own.slice(SYMBOL_SOURCE_PREFIX.length, SYMBOL_SOURCE_PREFIX.length + source.length);
}

function analyzeSymbolSource(source: string): Module | undefined {
	let module: Module;
	try {
		module = analyzeModule(`${SYMBOL_SOURCE_PREFIX}${source};`, { path: SYMBOL_SOURCE_PATH });
	} catch {
		return undefined;
	}

	return module.diagnostics.some((diagnostic) => diagnostic.severity === 'error')
		? undefined
		: module;
}

// An unresolved reference is one the analyzer could not bind to a declaration
// inside this source, which is exactly a name closed over from the component
// body that produced the symbol.
function freeValueNames(module: Module): ReadonlySet<string> {
	const names = new Set<string>();
	for (const reference of unresolvedReferences(module)) {
		if (reference.inTypePosition) continue;
		names.add(reference.name);
	}

	return names;
}

// The code each call calls, and what is passed to a call or `new`, as written.
function callSourceText(module: Module) {
	const callees = new Set<string>();
	const passed = new Set<string>();
	const written = ({ start, end }: Node) => module.source.slice(start, end);
	const passes = (call: CallExpression | NewExpression) => {
		for (const argument of call.arguments) passed.add(written(argument));
	};
	walk(module.program, {
		CallExpression(call) {
			callees.add(written(call.callee));
			passes(call);
		},
		NewExpression: passes,
	});
	return { callees, passed };
}

function staticMemberKeys(module: Module, name: string): ReadonlySet<string> | null {
	const keys = new Set<string>();
	for (const reference of unresolvedReferences(module)) {
		if (reference.inTypePosition || reference.name !== name) continue;
		if (reference.isWrite) return null;
		const member = module.parentOf(reference.node);
		if (member?.type !== 'MemberExpression' || member.object !== reference.node) return null;
		const key = staticMemberKey(member);
		if (key === null || isAssignmentTarget(module, member)) return null;
		keys.add(key);
	}
	return keys;
}

const staticMemberKey = ({ property, computed }: MemberExpression) => staticKey(property, computed);

function isAssignmentTarget(module: Module, member: MemberExpression): boolean {
	const parent = module.parentOf(member);
	if (parent?.type === 'AssignmentExpression') return parent.left === member;
	return (
		parent?.type === 'UpdateExpression' ||
		(parent?.type === 'UnaryExpression' && parent.operator === 'delete')
	);
}

/** Syntax that gives the value of the expression inside it. */
const isTransparent = (node: Node): node is Wrapper | ChainExpression =>
	is.Wrapper(node) || node.type === 'ChainExpression';

function valueOf(node: Node): Node {
	let current = node;
	while (isTransparent(current)) current = current.expression;
	return current;
}

function memberChain(value: Expression | null): SymbolSourceSemantics['memberChain'] {
	if (!value) return null;
	const keys: string[] = [];
	let node = valueOf(value);
	while (node.type === 'MemberExpression') {
		const key = staticMemberKey(node);
		if (key === null) return null;
		keys.unshift(key);
		node = valueOf(node.object);
	}
	return node.type === 'Identifier' ? { root: node.name, keys } : null;
}

const isUndefined = (node: Node) => node.type === 'Identifier' && node.name === 'undefined';

function exits(statement: Node | undefined): boolean {
	if (statement?.type === 'BlockStatement') return exits(statement.body.at(-1));
	return statement?.type === 'ReturnStatement' || statement?.type === 'ThrowStatement';
}

function firstAbsentUse(module: Module, name: string, key: string | undefined): AbsentUse | null {
	const unresolved = unresolvedReferences(module);
	const roots = new Set<Node>();
	for (const { inTypePosition, name: used, node } of unresolved) {
		if (inTypePosition || used !== name) continue;
		if (key === undefined) {
			roots.add(node);
			continue;
		}
		const member = module.parentOf(node);
		if (member?.type === 'MemberExpression' && member.object === node && staticMemberKey(member) === key)
			roots.add(member);
	}
	const isRoot = (node: Node) => roots.has(valueOf(node));
	// The value itself, or a member read through it.
	const readsRoot = (node: Node): boolean => {
		const value = valueOf(node);
		return roots.has(value) || (value.type === 'MemberExpression' && readsRoot(value.object));
	};
	const isTypeofRoot = (node: Node) =>
		node.type === 'UnaryExpression' && node.operator === 'typeof' && isRoot(node.argument);
	const comparesNullish = (node: BinaryExpression, loose: boolean) => {
		const pair = (a: Node, b: Node) =>
			(isRoot(a) && (isUndefined(b) || (loose && is.NullLiteral(b)))) ||
			(isTypeofRoot(a) && is.StringLiteral(b) && b.value === 'undefined');
		const left = valueOf(node.left);
		const right = valueOf(node.right);
		return pair(left, right) || pair(right, left);
	};
	// Truthy only while the prop is there: the prop itself, a read of a field through it, or a check that it is defined.
	const provesPresent = (test: Node): boolean => {
		if (readsRoot(test)) return true;
		const node = valueOf(test);
		if (node.type === 'UnaryExpression' && node.operator === '!') return provesAbsent(node.argument);
		if (node.type === 'LogicalExpression' && node.operator === '&&')
			return provesPresent(node.left) || provesPresent(node.right);
		if (node.type === 'BinaryExpression' && (node.operator === '!==' || node.operator === '!='))
			return comparesNullish(node, node.operator === '!=');
		return false;
	};
	// Falsy only while the prop is there.
	const provesAbsent = (test: Node): boolean => {
		const node = valueOf(test);
		if (node.type === 'UnaryExpression' && node.operator === '!') return provesPresent(node.argument);
		if (node.type === 'LogicalExpression' && node.operator === '||')
			return provesAbsent(node.left) || provesAbsent(node.right);
		if (node.type === 'BinaryExpression' && (node.operator === '===' || node.operator === '=='))
			return comparesNullish(node, node.operator === '==');
		return false;
	};
	// An `if` that leaves the function while the prop is missing guards every statement after it.
	const earlierExitGuards = (body: ReadonlyArray<Node>, statement: Node) =>
		body
			.slice(0, body.indexOf(statement))
			.some(
				(earlier) =>
					earlier.type === 'IfStatement' &&
					provesAbsent(earlier.test) &&
					exits(earlier.consequent),
			);
	const guarded = (node: Node): boolean => {
		let child = node;
		for (let parent = module.parentOf(child); parent; child = parent, parent = module.parentOf(parent)) {
			if (parent.type === 'ConditionalExpression' || parent.type === 'IfStatement') {
				if (parent.consequent === child && provesPresent(parent.test)) return true;
				if (parent.alternate === child && provesAbsent(parent.test)) return true;
			}
			if (parent.type === 'LogicalExpression' && parent.right === child) {
				if (parent.operator === '&&' && provesPresent(parent.left)) return true;
				if (parent.operator === '||' && provesAbsent(parent.left)) return true;
			}
			if (parent.type === 'BlockStatement' && earlierExitGuards(parent.body, child)) return true;
		}
		return false;
	};
	const parentPast = (node: Node): { node: Node; parent: Node | null } => {
		let current = node;
		let parent = module.parentOf(current);
		while (is.Wrapper(parent)) {
			current = parent;
			parent = module.parentOf(parent);
		}
		return { node: current, parent };
	};
	// Positions that only test the value or hand it on as it is, which an undefined value passes through as it would in JavaScript.
	const flowsSafely = (start: Node): boolean => {
		const { node, parent } = parentPast(start);
		if (!parent) return true;
		switch (parent.type) {
			case 'IfStatement':
			case 'WhileStatement':
			case 'DoWhileStatement':
			case 'ForStatement':
				return parent.test === node;
			case 'ConditionalExpression':
				return parent.test === node || flowsSafely(parent);
			case 'ChainExpression':
			case 'LogicalExpression':
				return flowsSafely(parent);
			case 'SequenceExpression':
				return parent.expressions.at(-1) !== node || flowsSafely(parent);
			case 'UnaryExpression':
				return parent.operator === '!' || parent.operator === 'typeof' || parent.operator === 'void';
			case 'BinaryExpression':
				return ['===', '!==', '==', '!='].includes(parent.operator);
			case 'TemplateLiteral':
			case 'ExpressionStatement':
			case 'ReturnStatement':
			case 'ArrayExpression':
				return true;
			case 'CallExpression':
			case 'NewExpression':
				return parent.callee !== node;
			case 'ArrowFunctionExpression':
				return parent.body === node;
			case 'Property':
				return parent.value === node && module.parentOf(parent)?.type === 'ObjectExpression';
			case 'AssignmentExpression':
				// Handed to a name the handler did not declare: a state write, never an alias the handler reads into later.
				return (
					parent.right === node &&
					parent.operator === '=' &&
					unresolved.some((reference) => reference.node === parent.left)
				);
			default:
				return false;
		}
	};
	const useAt = (kind: AbsentUse['kind'], node: Node): AbsentUse => ({
		kind,
		source: module.source.slice(node.start, node.end),
		offset: node.start - SYMBOL_SOURCE_PREFIX.length,
	});
	for (const root of [...roots].sort((left, right) => left.start - right.start)) {
		const { node, parent } = parentPast(root);
		if (
			(parent?.type === 'MemberExpression' && parent.object === node) ||
			(parent?.type === 'CallExpression' && parent.callee === node)
		) {
			if (parent.optional || guarded(parent)) continue;
			return useAt(parent.type === 'CallExpression' ? 'call' : 'member', parent);
		}
		if (!flowsSafely(root)) return useAt('use', parent ?? root);
	}
	return null;
}

const statementFreeNamesMemo = createSourceMemo<ReadonlySet<string> | null>(2048);

/** The names a module-scope statement reads without declaring, as the analyzer resolves them; null when it cannot be read. */
export function statementFreeNames(source: string): ReadonlySet<string> | null {
	return statementFreeNamesMemo('', source, () => {
		try {
			const module = analyzeModule(source, { path: SYMBOL_SOURCE_PATH });
			return module.diagnostics.some((diagnostic) => diagnostic.severity === 'error')
				? null
				: freeValueNames(module);
		} catch {
			return null;
		}
	});
}

const runnerFreeNamesMemo = createSourceMemo<SymbolSourceSemantics>(2048);

// The emitters bind each dependency's local from the graph, so only the rest can need the defining file's scope.
export function asyncRunnerScopeNames(symbol: {
	readonly source: string;
	readonly dependencies?: ReadonlyArray<{ readonly local: { readonly name: string } }>;
}): ReadonlySet<string> | undefined {
	const semantics = runnerFreeNamesMemo('', symbol.source, () => symbolSourceSemantics(symbol.source));
	if (semantics.analysisFailed) return undefined;
	const locals = new Set((symbol.dependencies ?? []).map((dependency) => dependency.local.name));
	return new Set([...semantics.freeNames].filter((name) => !locals.has(name)));
}
