import {
	analyzeModule,
	evaluateConstantExpression,
	evaluateModuleLocalConstants,
	findAll,
	type AnalyzedModule,
} from '@markless/compiler';
import { TSRX_SOURCE_FILE } from '../virtual-ids.ts';
import { insideFunction, localFunctionModule } from './local-function.ts';

type Ast = { readonly type: string; readonly start: number; readonly end: number } & Record<
	string,
	unknown
>;
type Binding = NonNullable<ReturnType<AnalyzedModule['bindingOf']>>;

/** A call whose arguments the build knows: what the build may run ahead of time. */
export type SetupCall = ImportedSetupCall | LocalSetupCall;

/**
 * An argument that is the result of another candidate call of the same module (spec 16, "Arguments that are other
 * calls' results"). Its place in `args` holds `null`; the runs fill it with that call's result.
 */
export type ResultArgument = {
	readonly index: number;
	/** The other call's place in the module's list of calls. */
	readonly call: number;
	/** The page awaits the other call's result before passing it. */
	readonly awaited: boolean;
	readonly label: string;
};

/** A call to an imported function. */
export type ImportedSetupCall = {
	readonly start: number;
	readonly end: number;
	readonly specifier: string;
	readonly exportName: string;
	readonly args: readonly unknown[];
	readonly resultArgs?: readonly ResultArgument[];
};

/** A call to a function declared at the top level of the same module, with the module the build runs for it. */
export type LocalSetupCall = {
	readonly start: number;
	readonly end: number;
	readonly local: { readonly name: string; readonly module: string };
	readonly args: readonly unknown[];
	readonly resultArgs?: readonly ResultArgument[];
};

/** A call that looks like setup but is not a candidate, and why. */
export type SetupCallRefusal = {
	readonly start: number;
	readonly callee: string;
	readonly reason: string;
};

const NOT_CONSTANT = { ok: false } as const;
// The framework's own calls (state, computed, shared, ...) are compiled, never run ahead of time.
const FRAMEWORK_SCOPE = '@markless/';

export function setupCalls(
	source: string,
	filename: string,
): { calls: SetupCall[]; refused: SetupCallRefusal[] } {
	let module: AnalyzedModule;
	try {
		module = analyzeModule(source, { path: filename });
	} catch {
		return { calls: [], refused: [] };
	}
	const nodes = findAll(module.program, 'CallExpression') as unknown as Ast[];
	const scan: ModuleScan = {
		module,
		source,
		constants: moduleConstants(module, source, filename),
		calleesByText: calleesByCallText(module, source, nodes),
		componentModule: TSRX_SOURCE_FILE.test(filename),
		found: new Map(),
	};
	for (const node of nodes) foundAt(scan, node);
	withoutUnsharedResults(scan);
	const kept = nodes.filter((node) => isFound(scan.found.get(node)));
	const placeOf = new Map(kept.map((node, place) => [scan.found.get(node) as Found, place]));
	const calls = kept.map((node) => {
		const { call, inner } = scan.found.get(node) as Found;
		if (inner.length === 0) return call;
		const resultArgs = inner.map(({ index, from, awaited }) => ({
			index,
			call: placeOf.get(from)!,
			awaited,
			label: `${from.label}@${from.call.start}`,
		}));
		return { ...call, resultArgs };
	});
	const refused: SetupCallRefusal[] = [];
	for (const node of nodes) {
		const found = scan.found.get(node);
		const callee = setupCallee(module, node);
		if (typeof found === 'string' && callee)
			refused.push({ start: node.start, callee: calleeName(callee), reason: found });
	}
	return { calls, refused };
}

type ModuleScan = {
	readonly module: AnalyzedModule;
	readonly source: string;
	readonly constants: ModuleConstants;
	readonly calleesByText: Map<string, Set<number | string>>;
	readonly componentModule: boolean;
	/** Each call looked at: its candidate, why it is not one, or `null` while it is being looked at or is not setup. */
	readonly found: Map<Ast, Found | string | null>;
};

type InnerResult = {
	readonly index: number;
	readonly from: Found;
	readonly awaited: boolean;
	/** The `const` the page keeps the result in, when it does not pass the call itself. */
	readonly binding?: Binding;
};

type Found = {
	readonly node: Ast;
	readonly call: SetupCall;
	readonly label: string;
	readonly inner: readonly InnerResult[];
};

const isFound = (entry: Found | string | null | undefined): entry is Found =>
	typeof entry === 'object' && entry !== null;

function foundAt(scan: ModuleScan, node: Ast): Found | string | null {
	if (scan.found.has(node)) return scan.found.get(node)!;
	scan.found.set(node, null);
	const callee = setupCallee(scan.module, node);
	const found = callee ? setupCallAt(scan, node, callee) : null;
	scan.found.set(node, found);
	return found;
}

/** The candidate a call is, or why it is not one. */
function setupCallAt(scan: ModuleScan, node: Ast, callee: Callee): Found | string {
	if (scan.componentModule && !insideComponent(scan.module, node))
		return 'it sits outside a component, in code the browser copies as written';
	const known = knownArguments(scan, node);
	if (typeof known === 'string') return known;
	const { args, inner } = known;
	if ((scan.calleesByText.get(scan.source.slice(node.start, node.end))?.size ?? 0) > 1)
		return 'the same call text names another function elsewhere in this module';
	const label = calleeName(callee);
	if ('exportName' in callee)
		return { node, call: { start: node.start, end: node.end, ...callee, args }, label, inner };
	const site = { start: node.start, end: node.end, atLoad: !insideFunction(scan.module, node) };
	const moved = localFunctionModule(
		scan.module,
		scan.source,
		callee.local,
		site,
		scan.constants.values,
	);
	if ('refusal' in moved) return moved.refusal;
	return {
		node,
		call: { start: node.start, end: node.end, local: { name: callee.local.name, module: moved.source }, args },
		label,
		inner,
	};
}

// Each argument is plain data the build knows, or the result of another candidate call of this module.
function knownArguments(
	scan: ModuleScan,
	call: Ast,
): { args: unknown[]; inner: InnerResult[] } | string {
	const args: unknown[] = [];
	const inner: InnerResult[] = [];
	for (const [index, argument] of (call.arguments as Ast[]).entries()) {
		if (argument.type === 'SpreadElement') return 'an argument is not known at build time';
		const value = argumentValue(argument, scan.constants);
		if (value.ok) {
			args.push(value.value);
			continue;
		}
		const result = resultArgument(scan, argument, index);
		if (typeof result === 'string') return result;
		if (!result) return unknownArgumentReason(scan.module, argument);
		args.push(null);
		inner.push(result);
	}
	if (inner.length > 0 && scan.componentModule)
		return 'an argument is the result of another call, which the build passes on in plain modules only';
	return { args, inner };
}

// `f(g(x))`, `f(await g(x))`, or a `const` holding either that only candidate calls are handed.
function resultArgument(scan: ModuleScan, argument: Ast, index: number): InnerResult | string | null {
	const direct = innerCall(unwrapped(argument));
	if (direct) {
		const from = foundAt(scan, direct.call);
		return isFound(from) ? { index, from, awaited: direct.awaited } : null;
	}
	if (argument.type !== 'Identifier') return null;
	const binding = scan.module.referenceOf(argument as never)?.binding;
	const declared = binding ? constCall(scan.module, binding) : null;
	if (!binding || !declared) return null;
	const from = foundAt(scan, declared.call);
	return isFound(from) ? { index, from, awaited: declared.awaited, binding } : null;
}

function unwrapped(node: Ast): Ast {
	let current = node;
	while (current.type === 'ParenthesizedExpression') current = current.expression as Ast;
	return current;
}

function innerCall(node: Ast | null | undefined): { call: Ast; awaited: boolean } | null {
	if (!node) return null;
	const awaited = node.type === 'AwaitExpression';
	const call = awaited ? unwrapped(node.argument as Ast) : node;
	return call.type === 'CallExpression' ? { call, awaited } : null;
}

// A `const name = g(...)` or `const name = await g(...)` declared once, not destructured.
function constCall(module: AnalyzedModule, binding: Binding): { call: Ast; awaited: boolean } | null {
	const [name, ...others] = binding.declarations;
	if (!name || others.length > 0) return null;
	const declarator = module.parentOf(name) as Ast | null;
	if (declarator?.type !== 'VariableDeclarator' || (declarator.id as Ast) !== (name as unknown as Ast))
		return null;
	const statement = module.parentOf(declarator as never) as Ast | null;
	if (statement?.type !== 'VariableDeclaration' || statement.kind !== 'const' || !declarator.init) return null;
	return innerCall(unwrapped(declarator.init as Ast));
}

// A result the page keeps in a `const` is passed only to calls the build runs, which the runs check write nothing
// through it; any other use could change it before a call reads it. Refusing one call can refuse others, so repeat.
function withoutUnsharedResults(scan: ModuleScan) {
	let changed = true;
	while (changed) {
		changed = false;
		for (const [node, found] of scan.found) {
			if (!isFound(found)) continue;
			const reason = unsharedResultReason(scan, found);
			if (!reason) continue;
			scan.found.set(node, reason);
			changed = true;
		}
	}
}

function unsharedResultReason(scan: ModuleScan, found: Found): string | null {
	for (const { from, binding } of found.inner) {
		if (scan.found.get(from.node) !== from)
			return `argument ${from.label}(...) is not run by the build`;
		if (!binding) continue;
		for (const reference of binding.references) {
			if (reference.inTypePosition) continue;
			const consumer = consumingCall(scan.module, reference.node as unknown as Ast);
			if (!consumer || !isFound(scan.found.get(consumer)))
				return `argument \`${binding.name}\` is also used by code the build does not run, which could change it`;
		}
	}
	return null;
}

// The call a reference is an argument of, through parentheses.
function consumingCall(module: AnalyzedModule, reference: Ast): Ast | null {
	let child = reference;
	let parent = module.parentOf(child as never) as Ast | null;
	while (parent?.type === 'ParenthesizedExpression') {
		child = parent;
		parent = module.parentOf(parent as never) as Ast | null;
	}
	if (parent?.type !== 'CallExpression') return null;
	return (parent.arguments as Ast[]).includes(child) ? parent : null;
}

type Callee =
	| { readonly specifier: string; readonly exportName: string }
	| { readonly local: { readonly name: string; readonly offset: number; readonly binding: Binding } };

function setupCallee(module: AnalyzedModule, call: Ast): Callee | null {
	const callee = call.callee as Ast;
	if (callee.type !== 'Identifier' || call.optional) return null;
	const binding = module.referenceOf(callee as never)?.binding;
	if (!binding) return null;
	const record = binding.import;
	if (record) {
		if (record.typeOnly || record.kind !== 'named') return null;
		if (record.specifier.startsWith(FRAMEWORK_SCOPE)) return null;
		return { specifier: record.specifier, exportName: record.name ?? 'default' };
	}
	const offset = topLevelFunctionOffset(module, binding);
	return offset === null ? null : { local: { name: binding.name, offset, binding } };
}

// A function declared at the top level, or a top-level `const` holding one; a component is not setup.
function topLevelFunctionOffset(module: AnalyzedModule, binding: Binding): number | null {
	if (binding.scope.id !== module.rootScope.id) return null;
	const name = binding.declarations[0];
	if (!name) return null;
	const declaration = module.parentOf(name) as Ast | null;
	if (declaration?.type === 'FunctionDeclaration') return functionOffset(declaration);
	if (declaration?.type !== 'VariableDeclarator') return null;
	const statement = module.parentOf(declaration as never) as Ast | null;
	if (statement?.type !== 'VariableDeclaration' || statement.kind !== 'const') return null;
	const init = declaration.init as Ast | null;
	if (init?.type !== 'ArrowFunctionExpression' && init?.type !== 'FunctionExpression') return null;
	return functionOffset(init);
}

function functionOffset(fn: Ast): number | null {
	return isComponent(fn) ? null : fn.start;
}

// Emitted code finds a call by its text, so one text must name one function everywhere in the module.
function calleesByCallText(
	module: AnalyzedModule,
	source: string,
	nodes: readonly Ast[],
): Map<string, Set<number | string>> {
	const callees = new Map<string, Set<number | string>>();
	for (const node of nodes) {
		const callee = node.callee as Ast;
		if (callee.type !== 'Identifier') continue;
		const binding = module.referenceOf(callee as never)?.binding;
		const text = source.slice(node.start, node.end);
		let named = callees.get(text);
		if (!named) callees.set(text, (named = new Set()));
		named.add(binding?.id ?? `global:${String(callee.name)}`);
	}
	return callees;
}

// The compiler places a stored result in the modules a component's code moves to: its handlers, behaviors and computeds.
function insideComponent(module: AnalyzedModule, node: Ast): boolean {
	for (const scope of module.scopeOf(node as never).ancestors()) {
		if (scope.kind === 'function' && isComponent(scope.node as unknown as Ast)) return true;
	}
	return false;
}

function isComponent(fn: Ast): boolean {
	return (fn.body as Ast | null)?.type === 'JSXCodeBlock';
}

function calleeName(callee: Callee): string {
	return 'exportName' in callee ? callee.exportName : callee.local.name;
}

function unknownArgumentReason(module: AnalyzedModule, argument: Ast): string {
	if (argument.type !== 'Identifier') return 'an argument is not known at build time';
	const binding = module.referenceOf(argument as never)?.binding;
	const name = String(argument.name);
	if (binding && isStateBinding(module, binding))
		return `argument \`${name}\` is state, which only the page knows`;
	if (binding && isComponentProp(module, binding))
		return `argument \`${name}\` is a prop, which only the page knows`;
	return `argument \`${name}\` is not known at build time`;
}

function isStateBinding(module: AnalyzedModule, binding: Binding): boolean {
	const name = binding.declarations[0];
	const declarator = name ? (module.parentOf(name) as Ast | null) : null;
	const init = declarator?.type === 'VariableDeclarator' ? (declarator.init as Ast | null) : null;
	if (init?.type !== 'CallExpression') return false;
	const callee = init.callee as Ast;
	const record =
		callee.type === 'Identifier' ? module.referenceOf(callee as never)?.binding?.import : null;
	return !!record?.specifier.startsWith(FRAMEWORK_SCOPE) && record.name === 'state';
}

// A component's props are its function's parameters, however they are destructured.
function isComponentProp(module: AnalyzedModule, binding: Binding): boolean {
	for (const scope of binding.scope.ancestors()) {
		if (scope.kind !== 'function') continue;
		const fn = scope.node as unknown as Ast;
		if (!isComponent(fn)) return false;
		const name = binding.declarations[0] as unknown as Ast | undefined;
		return (fn.params as Ast[]).some(
			(param) => !!name && name.start >= param.start && name.end <= param.end,
		);
	}
	return false;
}

type ModuleConstants = {
	readonly module: AnalyzedModule;
	/** Evaluated the first time an argument names one. */
	readonly values: () => Readonly<Record<string, unknown>>;
};

function moduleConstants(module: AnalyzedModule, source: string, filename: string): ModuleConstants {
	let values: Readonly<Record<string, unknown>> | undefined;
	return {
		module,
		values: () => (values ??= evaluateModuleLocalConstants({ filename, source })),
	};
}

// A literal, or a top-level `const` holding plain data no statement writes through.
function argumentValue(argument: Ast, constants: ModuleConstants) {
	return evaluateConstantExpression(argument as never, (identifier) => {
		const binding = constants.module.referenceOf(identifier as never)?.binding;
		if (!binding || binding.scope.id !== constants.module.rootScope.id) return NOT_CONSTANT;
		const values = constants.values();
		return Object.hasOwn(values, binding.name)
			? ({ ok: true, value: values[binding.name] } as const)
			: NOT_CONSTANT;
	});
}

