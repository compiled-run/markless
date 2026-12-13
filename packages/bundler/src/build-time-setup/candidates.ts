import {
	analyzeModule,
	evaluateConstantExpression,
	evaluateModuleLocalConstants,
	findAll,
	messageField,
	parameterArguments,
	workerMessageFacts,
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

/**
 * Arguments drawn from a set of values the build can list (spec 16, "Arguments from a fixed set of values"): the call
 * stands for one candidate per combination, each with those values in `args`, and the page picks by its own values.
 */
export type FiniteArguments = {
	/** Argument places whose values the page supplies. */
	readonly indices: readonly number[];
	/** Where the callee's name ends, so the page can wrap the function and keep its arguments as written. */
	readonly calleeEnd: number;
	/**
	 * `const`s in scope at the call whose values picked the results this call takes, as the page names them: the page
	 * passes their values beside its own, so it reads the result stored for that pairing.
	 */
	readonly keys?: readonly string[];
};

/** A call to an imported function. */
export type ImportedSetupCall = {
	readonly start: number;
	readonly end: number;
	readonly finite?: FiniteArguments;
	/** This combination's values of `finite.keys`. */
	readonly keyValues?: readonly unknown[];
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
	readonly finite?: FiniteArguments;
	readonly keyValues?: readonly unknown[];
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

/** Plain-data `const` exports of imported modules, by the specifier the importer wrote and the export name. */
export type ImportedConstants = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

/** The values each field of a posted message takes, by field; null where the build cannot list them. */
export type MessageFields = Readonly<Record<string, readonly unknown[] | null>>;

/** What a module posts to a worker it starts: the worker's module as written, and its messages' fields (null: unknown). */
export type PostedMessages = {
	readonly specifier: string;
	readonly fields: MessageFields | null;
	/** Where the expression that starts the worker sits; absent for a `SharedWorker`. */
	readonly start?: { readonly start: number; readonly end: number };
};

export function setupCalls(
	source: string,
	filename: string,
	imported: ImportedConstants = {},
	/** When the module runs as a worker: the fields of the messages the pages that start it post. */
	messages?: MessageFields,
): { calls: SetupCall[]; refused: SetupCallRefusal[]; importedConstants: string[]; posted: PostedMessages[] } {
	let module: AnalyzedModule;
	try {
		module = analyzeModule(source, { path: filename });
	} catch {
		return { calls: [], refused: [], importedConstants: [], posted: [] };
	}
	const nodes = findAll(module.program, 'CallExpression') as unknown as Ast[];
	const scan: ModuleScan = {
		module,
		source,
		constants: moduleConstants(module, source, filename, imported),
		calleesByText: calleesByCallText(module, source, nodes),
		componentModule: TSRX_SOURCE_FILE.test(filename),
		found: new Map(),
		workers: workerMessageFacts(module),
		...(messages ? { messages } : {}),
	};
	for (const node of nodes) foundAt(scan, node);
	withoutUnsharedResults(scan);
	const kept = nodes.flatMap((node) => {
		const found = scan.found.get(node);
		return isFound(found) ? variants(found).map((variant) => ({ found, ...variant })) : [];
	});
	// A taking combination takes the result made with the same values of the `const`s both read.
	const placeOf = (from: Found, values: ReadonlyMap<Binding, unknown>) =>
		kept.findIndex(
			(other) =>
				other.found === from &&
				[...other.values].every(([binding, value]) => Object.is(values.get(binding), value)),
		);
	const calls = kept.map(({ found: { inner }, call, values }) => {
		if (inner.length === 0) return call;
		const resultArgs = inner.map(({ index, from, awaited }) => {
			const place = placeOf(from, values);
			const picked = [...kept[place]!.values].map(([binding, value]) => `${binding.name} = ${JSON.stringify(value)}`);
			return {
				index,
				call: place,
				awaited,
				label: `${from.label}@${from.call.start}${picked.length > 0 ? ` for ${picked.join(', ')}` : ''}`,
			};
		});
		return { ...call, resultArgs };
	});
	const refused: SetupCallRefusal[] = [];
	for (const node of nodes) {
		const found = scan.found.get(node);
		const callee = setupCallee(module, node);
		if (typeof found === 'string' && callee)
			refused.push({ start: node.start, callee: calleeName(callee), reason: found });
	}
	const posted = scan.workers.starts.map(({ specifier, posted: messages, node, shared }) => ({
		specifier,
		fields: messages && postedFields(scan, messages as readonly Ast[]),
		...(shared ? {} : { start: { start: node.start, end: node.end } }),
	}));
	return { calls, refused, importedConstants: [...scan.constants.requested], posted };
}

// The fields of object literals posted to one worker; a field missing from one of them, or unlisted in one, is unknown.
function postedFields(scan: ModuleScan, messages: readonly Ast[]): MessageFields | null {
	const each: Map<string, readonly unknown[] | null>[] = [];
	for (const message of messages) {
		const object = unwrappedTypes(message);
		if (object.type !== 'ObjectExpression') return null;
		const fields = new Map<string, readonly unknown[] | null>();
		for (const property of object.properties as Ast[]) {
			const key = property.key as Ast | undefined;
			if (property.type !== 'Property' || property.computed || property.kind !== 'init' || key?.type !== 'Identifier')
				return null;
			fields.set(String(key.name), finiteValues(scan, property.value as Ast, new Set(), true));
		}
		each.push(fields);
	}
	const names = new Set(each.flatMap((fields) => [...fields.keys()]));
	return Object.fromEntries(
		[...names].map((name) => {
			const values = each.map((fields) => fields.get(name));
			return [name, values.every((value) => Array.isArray(value)) ? [...new Set(values.flat())] : null];
		}),
	);
}

type ModuleScan = {
	readonly module: AnalyzedModule;
	readonly source: string;
	readonly constants: ModuleConstants;
	readonly calleesByText: Map<string, Set<number | string>>;
	readonly componentModule: boolean;
	/** Each call looked at: its candidate, why it is not one, or `null` while it is being looked at or is not setup. */
	readonly found: Map<Ast, Found | string | null>;
	readonly workers: ReturnType<typeof workerMessageFacts>;
	/** When the module runs as a worker, the fields of the messages it receives. */
	readonly messages?: MessageFields;
};

type InnerResult = {
	readonly index: number;
	readonly from: Found;
	readonly awaited: boolean;
	/** The `const` the page keeps the result in, when it does not pass the call itself. */
	readonly binding?: Binding;
	/** The `const`s whose values picked which of the other call's results this is. */
	readonly keys: readonly Dimension[];
};

/** A set of values one candidate per value stands for: an argument place, a `const` the call's results depend on, or both. */
type Dimension = { readonly values: readonly unknown[]; readonly index?: number; readonly binding?: Binding };

type Found = {
	readonly node: Ast;
	readonly call: SetupCall;
	readonly label: string;
	readonly inner: readonly InnerResult[];
	/** Each finite argument's values, by its place, with the `const` it reads when it is one. */
	readonly finite: readonly (Dimension & { readonly index: number })[];
	/** `const`s the results this call takes were picked by, which none of its own arguments reads. */
	readonly keys: readonly (Dimension & { readonly binding: Binding })[];
};

/** At most this many results are stored for one call whose arguments come from fixed sets: one per combination. */
export const FINITE_ARGUMENT_COMBINATIONS_MAX = 16;

// One candidate per combination of the finite arguments' and keys' values, with the value each `const` holds in it.
function variants({ call, finite, keys }: Found): { call: SetupCall; values: Map<Binding, unknown> }[] {
	let combinations: { args: unknown[]; keyValues: unknown[]; values: Map<Binding, unknown> }[] = [
		{ args: [...call.args], keyValues: [], values: new Map() },
	];
	for (const dimension of [...finite, ...keys])
		combinations = combinations.flatMap((combination) =>
			dimension.values.map((value) => ({
				args:
					dimension.index === undefined
						? combination.args
						: combination.args.map((arg, at) => (at === dimension.index ? value : arg)),
				keyValues: dimension.index === undefined ? [...combination.keyValues, value] : combination.keyValues,
				values: dimension.binding ? new Map(combination.values).set(dimension.binding, value) : combination.values,
			})),
		);
	return combinations.map(({ args, keyValues, values }) => ({
		call: { ...call, args, ...(keys.length > 0 ? { keyValues } : {}) },
		values,
	}));
}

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
	const { args, inner, finite, keys } = known;
	if ((scan.calleesByText.get(scan.source.slice(node.start, node.end))?.size ?? 0) > 1)
		return 'the same call text names another function elsewhere in this module';
	const label = calleeName(callee);
	const where = {
		start: node.start,
		end: node.end,
		...(finite.length > 0 || keys.length > 0
			? {
					finite: {
						indices: finite.map(({ index }) => index),
						calleeEnd: (node.callee as Ast).end,
						...(keys.length > 0 ? { keys: keys.map(({ binding }) => binding.name) } : {}),
					},
				}
			: {}),
	};
	if ('exportName' in callee) return { node, call: { ...where, ...callee, args }, label, inner, finite, keys };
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
		call: { ...where, local: { name: callee.local.name, module: moved.source }, args },
		label,
		inner,
		finite,
		keys,
	};
}

// Each argument is plain data the build knows, or the result of another candidate call of this module.
function knownArguments(
	scan: ModuleScan,
	call: Ast,
): { args: unknown[]; inner: InnerResult[]; finite: Found['finite'][number][]; keys: Found['keys'][number][] } | string {
	const args: unknown[] = [];
	const inner: InnerResult[] = [];
	const finite: Found['finite'][number][] = [];
	for (const [index, argument] of (call.arguments as Ast[]).entries()) {
		if (argument.type === 'SpreadElement') return 'an argument is not known at build time';
		const value = argumentValue(argument, scan.constants);
		if (value.ok) {
			args.push(value.value);
			continue;
		}
		args.push(null);
		const result = resultArgument(scan, argument, index);
		if (typeof result === 'string') return result;
		if (result) {
			inner.push(result);
			continue;
		}
		const values = finiteValues(scan, argument, new Set());
		if (!values) return unknownArgumentReason(scan, argument);
		const binding = constBinding(scan.module, argument);
		finite.push({ index, values, ...(binding ? { binding } : {}) });
	}
	const own = new Set(finite.map(({ binding }) => binding));
	const keys = [
		...new Map(
			inner.flatMap(({ keys: taken }) => taken.filter(({ binding }) => !own.has(binding)).map((key) => [key.binding!, key])),
		).values(),
	] as Found['keys'][number][];
	if (inner.length > 0 && scan.componentModule)
		return 'an argument is the result of another call, which the build passes on in plain modules only';
	if (finite.length > 0 && scan.componentModule)
		return 'an argument comes from a fixed set of values, which the build stores one result each for in plain modules only';
	const combinations = [...finite, ...keys].reduce((total, { values }) => total * values.length, 1);
	if (combinations > FINITE_ARGUMENT_COMBINATIONS_MAX)
		return `its arguments can take ${combinations} combinations of values, over the ${FINITE_ARGUMENT_COMBINATIONS_MAX} the build stores a result each for`;
	return { args, inner, finite, keys };
}

// `f(g(x))`, `f(await g(x))`, or a `const` holding either that only candidate calls are handed.
function resultArgument(scan: ModuleScan, argument: Ast, index: number): InnerResult | string | null {
	const direct = innerCall(unwrapped(argument));
	if (direct) {
		const from = foundAt(scan, direct.call);
		if (!isFound(from)) return null;
		const keys = pairedKeys(scan, argument, from);
		return typeof keys === 'string' ? keys : { index, from, awaited: direct.awaited, keys };
	}
	if (argument.type !== 'Identifier') return null;
	const binding = scan.module.referenceOf(argument as never)?.binding;
	const declared = binding ? constCall(scan.module, binding) : null;
	if (!binding || !declared) return null;
	const from = foundAt(scan, declared.call);
	if (!isFound(from)) return null;
	const keys = pairedKeys(scan, argument, from);
	return typeof keys === 'string' ? keys : { index, from, awaited: declared.awaited, binding, keys };
}

// The other call stands for one result per value of some `const`s; this call reads the same `const`s to take the one
// the page made. A value the page does not keep in a `const` it can see here cannot be read again, so it is refused.
function pairedKeys(scan: ModuleScan, argument: Ast, from: Found): Dimension[] | string {
	const keys: Dimension[] = [];
	const scope = scan.module.scopeOf(argument as never);
	for (const dimension of [...from.finite, ...from.keys]) {
		const { binding } = dimension;
		if (!binding)
			return `argument ${from.label}(...) comes in one result per value of its argument ${dimension.index! + 1}, which is not kept in a \`const\` this call can read`;
		if (scope.lookup(binding.name) !== binding)
			return `argument ${from.label}(...) comes in one result per value of \`${binding.name}\`, which this call cannot read`;
		keys.push({ values: dimension.values, binding });
	}
	return keys;
}

// The top-level-or-local `const` an argument reads, through type wrappers.
function constBinding(module: AnalyzedModule, argument: Ast): Binding | null {
	const read = unwrappedTypes(argument);
	if (read.type !== 'Identifier') return null;
	const binding = module.referenceOf(read as never)?.binding;
	if (!binding || binding.import || binding.declarations.length !== 1) return null;
	const declarator = module.parentOf(binding.declarations[0]!) as Ast | null;
	if (declarator?.type !== 'VariableDeclarator') return null;
	const statement = module.parentOf(declarator as never) as Ast | null;
	return statement?.type === 'VariableDeclaration' && statement.kind === 'const' ? binding : null;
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
			if (consumer && isFound(scan.found.get(consumer))) continue;
			if (postedCopy(scan, reference.node as unknown as Ast)) continue;
			return `argument \`${binding.name}\` is also used by code the build does not run, which could change it`;
		}
	}
	return null;
}

// A value posted with no transfer list, whole or inside literals, is copied, so the post leaves it as it was.
function postedCopy(scan: ModuleScan, reference: Ast): boolean {
	const messages = new Set<unknown>([...scan.workers.replies, ...scan.workers.starts.flatMap(({ posted }) => posted ?? [])]);
	let child = reference;
	for (let parent = scan.module.parentOf(child as never) as Ast | null; parent; parent = scan.module.parentOf(child as never) as Ast | null) {
		if (messages.has(child)) return parent.type === 'CallExpression' && (parent.arguments as Ast[]).length === 1;
		const inLiteral =
			TYPE_WRAPPERS.has(parent.type) ||
			parent.type === 'ObjectExpression' ||
			parent.type === 'ArrayExpression' ||
			parent.type === 'SpreadElement' ||
			(parent.type === 'MemberExpression' && (parent.object as Ast) === child) ||
			(parent.type === 'Property' && parent.kind === 'init' && (parent.value as Ast) === child);
		if (!inLiteral) return false;
		child = parent;
	}
	return false;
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

function unknownArgumentReason(scan: ModuleScan, argument: Ast): string {
	const { module } = scan;
	const field = messageField(module, argument as never, scan.workers.messageHandlers);
	if (field !== null)
		return scan.messages
			? `argument field \`${field}\` of the messages this worker receives is not listed at every place that posts them`
			: `argument field \`${field}\` of the messages this worker receives comes from no page the build saw start it`;
	if (argument.type !== 'Identifier') return 'an argument is not known at build time';
	const binding = module.referenceOf(argument as never)?.binding;
	const name = String(argument.name);
	if (binding && isStateBinding(module, binding))
		return `argument \`${name}\` is state, which only the page knows`;
	if (binding && isComponentProp(module, binding))
		return `argument \`${name}\` is a prop, which only the page knows`;
	if (binding?.import)
		return `argument \`${name}\` is imported from ${binding.import.specifier}, which does not export it as plain data`;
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

const TYPE_WRAPPERS = new Set([
	'ParenthesizedExpression',
	'TSAsExpression',
	'TSSatisfiesExpression',
	'TSNonNullExpression',
	'TSTypeAssertion',
]);
const BOOLEAN_OPERATORS = new Set(['===', '!==', '==', '!=', '<', '<=', '>', '>=', 'instanceof', 'in']);

// The values an argument can take, when the build can list them: a comparison or `!` (true or false), a conditional
// or `??` over listed values, `list.includes(x) ? x : other` over a constant list, a `const` holding one of these, a
// field of the messages a worker receives, and, with `parameters`, a parameter whose call sites pass such values.
function finiteValues(
	scan: ModuleScan,
	node: Ast,
	visiting: Set<Binding>,
	parameters = false,
): readonly unknown[] | null {
	const value = argumentValue(node, scan.constants);
	if (value.ok) return isListable(value.value) ? [value.value] : null;
	if (scan.messages) {
		const field = messageField(scan.module, node as never, scan.workers.messageHandlers);
		if (field !== null) return Object.hasOwn(scan.messages, field) ? scan.messages[field]! : null;
	}
	const either = (a: Ast, b: Ast) => {
		const first = finiteValues(scan, a, visiting, parameters);
		const second = first && finiteValues(scan, b, visiting, parameters);
		return first && second ? [...new Set([...first, ...second])] : null;
	};
	if (TYPE_WRAPPERS.has(node.type)) return finiteValues(scan, node.expression as Ast, visiting, parameters);
	if (node.type === 'BinaryExpression' && BOOLEAN_OPERATORS.has(String(node.operator))) return [true, false];
	if (node.type === 'UnaryExpression' && node.operator === '!') return [true, false];
	if (node.type === 'LogicalExpression' && node.operator === '??') return either(node.left as Ast, node.right as Ast);
	if (node.type === 'ConditionalExpression') {
		const listed = listedBy(scan, node.test as Ast, node.consequent as Ast);
		if (!listed) return either(node.consequent as Ast, node.alternate as Ast);
		const alternate = finiteValues(scan, node.alternate as Ast, visiting, parameters);
		return alternate ? [...new Set([...listed, ...alternate])] : null;
	}
	if (node.type !== 'Identifier') return null;
	const binding = scan.module.referenceOf(node as never)?.binding;
	if (!binding || visiting.has(binding)) return null;
	const passed = parameters ? parameterArguments(scan.module, binding) : null;
	if (passed) {
		const inner = new Set(visiting).add(binding);
		const each = passed.map((argument) => finiteValues(scan, argument as Ast, inner, true));
		return each.every((values) => values !== null) ? [...new Set(each.flat())] : null;
	}
	const [name, ...others] = binding.declarations;
	const declarator = name && others.length === 0 ? (scan.module.parentOf(name) as Ast | null) : null;
	if (declarator?.type !== 'VariableDeclarator' || (declarator.id as Ast) !== (name as unknown as Ast)) return null;
	const statement = scan.module.parentOf(declarator as never) as Ast | null;
	if (statement?.type !== 'VariableDeclaration' || statement.kind !== 'const' || !declarator.init) return null;
	return finiteValues(scan, declarator.init as Ast, new Set(visiting).add(binding), parameters);
}

// In `list.includes(x) ? x : ...`, `x` is one of the constant list's values: the same `const` or parameter, read twice.
function listedBy(scan: ModuleScan, test: Ast, consequent: Ast): readonly unknown[] | null {
	const call = unwrappedTypes(test);
	if (call.type !== 'CallExpression' || (call.arguments as Ast[]).length !== 1) return null;
	const callee = call.callee as Ast;
	if (callee.type !== 'MemberExpression' || callee.computed || (callee.property as Ast).name !== 'includes')
		return null;
	const list = argumentValue(callee.object as Ast, scan.constants);
	if (!list.ok || !Array.isArray(list.value) || !list.value.every(isListable)) return null;
	const tested = unwrappedTypes((call.arguments as Ast[])[0]!);
	const read = unwrappedTypes(consequent);
	if (tested.type !== 'Identifier' || read.type !== 'Identifier') return null;
	const binding = scan.module.referenceOf(tested as never)?.binding;
	if (!binding || binding !== scan.module.referenceOf(read as never)?.binding) return null;
	return binding.references.some((reference) => reference.isWrite) ? null : list.value;
}

function unwrappedTypes(node: Ast): Ast {
	let current = node;
	while (TYPE_WRAPPERS.has(current.type)) current = current.expression as Ast;
	return current;
}

// Values the page's own value is matched against by its JSON text.
const isListable = (value: unknown) =>
	typeof value === 'string' ||
	typeof value === 'boolean' ||
	value === null ||
	(typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0));

type ModuleConstants = {
	readonly module: AnalyzedModule;
	/** Evaluated the first time an argument names one. */
	readonly values: () => Readonly<Record<string, unknown>>;
	readonly imported: ImportedConstants;
	/** Specifiers an argument read a constant import of whose module's constants were not supplied. */
	readonly requested: Set<string>;
};

function moduleConstants(
	module: AnalyzedModule,
	source: string,
	filename: string,
	imported: ImportedConstants,
): ModuleConstants {
	let values: Readonly<Record<string, unknown>> | undefined;
	return {
		module,
		values: () => (values ??= evaluateModuleLocalConstants({ filename, source })),
		imported,
		requested: new Set(),
	};
}

// A literal, a top-level `const` holding plain data no statement writes through, or such a `const` another module exports.
function argumentValue(argument: Ast, constants: ModuleConstants) {
	return evaluateConstantExpression(argument as never, (identifier) => {
		const binding = constants.module.referenceOf(identifier as never)?.binding;
		if (!binding || binding.scope.id !== constants.module.rootScope.id) return NOT_CONSTANT;
		const record = binding.import;
		if (record) {
			if (record.typeOnly || record.kind === 'namespace') return NOT_CONSTANT;
			const exported = constants.imported[record.specifier];
			if (!exported) {
				constants.requested.add(record.specifier);
				return NOT_CONSTANT;
			}
			const name = record.name ?? 'default';
			return Object.hasOwn(exported, name) ? ({ ok: true, value: exported[name] } as const) : NOT_CONSTANT;
		}
		const values = constants.values();
		return Object.hasOwn(values, binding.name)
			? ({ ok: true, value: values[binding.name] } as const)
			: NOT_CONSTANT;
	});
}

