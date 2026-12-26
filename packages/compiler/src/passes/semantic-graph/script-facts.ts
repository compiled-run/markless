import {
	b,
	BindingFlags,
	walk,
	type ArrowFunctionExpression,
	type CallExpression,
	type Expression,
	type MemberExpression,
	type Node,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import {
	blockStatementNode,
	callNode,
	computedMemberNode,
	declarationNode,
	identifierNode,
	literalNode,
	memberNode,
	newNode,
	printJavaScript,
	returnStatementNode,
} from '../emit-codegen.ts';
import { parameterPropertiesUnwritable, writeParameterProperties } from '../type-erase.ts';
import { argumentsUseOf, testProvesGlobalDefined } from '../../js-ast.ts';
import { classLoweringStop, lowerClass } from './class-lowering.ts';
import { isFunctionNode, mapEveryChild } from '../../ast/nodes.ts';
import { sourceSpan as spanOf } from '../../ast/source.ts';
import { codeBlockOf } from '../../ast/tsrx.ts';
import type {
	SemanticScriptDeviceCall,
	SemanticScriptExport,
	SemanticScriptFunction,
	SemanticScriptGlobal,
	SemanticScriptImportUse,
	SemanticScriptModule,
	SemanticScriptStatement,
	SourceSpan,
} from '../../artifacts.ts';
import { DEVICE_CALLS, DEVICE_MODULE } from '@markless/serializer/native-device';
import { clientEnvValue, propertyName, takenBranch, unchained } from './client-env.ts';
import { moduleSemantics, type ModuleBinding, type ModuleSemantics } from './shared-ast.ts';

// Script facts read yuku's scope analysis only: what each name resolves to decides how the emitted JavaScript reaches it.

type Reference = ModuleSemantics['references'][number];
type ImportEntry = ModuleSemantics['imports'][number];

const PRINT = { format: 'pretty', indent: 1, comments: 'none' } as const;
const FRAMEWORK_PREFIX = '@markless/';
/** A Markless package whose functions are plain code a phone's script can run (@markless/ui's helpers), not the framework. */
const LIBRARY_PACKAGES: ReadonlyArray<string> = ['@markless/ui'];
/** Whether an import is the framework's own, which a phone's script reaches only through host services. */
const isFrameworkImport = (specifier: string): boolean =>
	specifier.startsWith(FRAMEWORK_PREFIX) &&
	!LIBRARY_PACKAGES.some((name) => specifier === name || specifier.startsWith(`${name}/`));
const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);

const within = (node: Node, outer: Node) => node.start >= outer.start && node.end <= outer.end;

/** The branches a client build never runs, whose names a script does not need. */
function deadIn(root: Node): Node[] {
	const found: Node[] = [];
	walk(root, {
		enter(node) {
			const dead = takenBranch(node)?.dead;
			if (dead) found.push(dead);
		},
	});
	return found;
}

/** `import.meta.url`: the `import.meta` member path a node reads, when it reads one. */
function metaPath(node: Node): string | undefined {
	if (node.type === 'MetaProperty') return 'import.meta';
	const read = unchained(node);
	if (read.type !== 'MemberExpression') return undefined;
	const object = metaPath(read.object);
	const name = propertyName(read);
	return object && (name ? `${object}.${name}` : object);
}

/** `<object>["name"]`, whatever the name. */
const member = (object: Expression, property: string | number) =>
	computedMemberNode(object, literalNode(property));

/** Where a module sits under `node_modules`: dependency code, which the app's author did not write and cannot change. */
function dependencyPath(filename: string): string | undefined {
	const path = `/${filename}`;
	const at = path.lastIndexOf('/node_modules/');
	return at === -1 ? undefined : path.slice(at + '/node_modules/'.length);
}

/**
 * What a script reads in place of a global the phone lacks, read in dependency code: a call that throws a ReferenceError
 * naming the global and the line that reads it, so a phone that reaches the line says which and where.
 */
function lackingGlobal(name: string, site: string): Expression {
	const message = `${name} is not available in a phone's script engine; ${site} reads it, dependency code the build kept with a warning`;
	const error = newNode(identifierNode('ReferenceError'), [literalNode(message)]);
	return callNode(
		b.FunctionExpression({
			body: blockStatementNode([b.ThrowStatement({ argument: error })]),
		}),
		[],
	);
}

/** A dependency module's reads of globals the phone lacks: which names it lacks, and the module's source for line numbers. */
type LackingGlobals = {
	readonly lacks: (name: string) => boolean;
	readonly source: string;
};

/** Whether a script's classes are lowered to functions (a build for Android, whose Hermes runs none) or kept as written (iOS). */
export type ScriptClasses = 'lower' | 'keep';

/** A copy of a tree as a script writes it: the client build's branches and values, and what `replaced` puts in place of a node. */
function scriptCopy(
	root: Node,
	replaced: ReadonlyMap<Node, Node>,
	classes: ScriptClasses,
): Node {
	const copyOf = (node: Node): Node => {
		const swapped = replaced.get(node);
		if (swapped) return swapped;
		const branch = takenBranch(node);
		if (branch) return branch.taken ? copyOf(branch.taken) : b.EmptyStatement({});
		const env = clientEnvValue(node);
		if (env !== undefined) return literalNode(env);
		const copy: Node = mapEveryChild(node, copyOf);
		// `{ count }` is written out, since its value may now be `__s.count`.
		if (copy.type === 'Property') return { ...copy, shorthand: false };
		if (classes === 'lower' && is.Class(copy) && classLoweringStop(copy) === null) {
			writeParameterProperties(copy);
			return lowerClass(copy);
		}
		return copy.type === 'ArrowFunctionExpression' && copy.async ? boundFunction(copy) : copy;
	};
	return copyOf(root);
}

/** Hermes runs async functions but not async arrows: one becomes an async function bound to the `this` around it. */
function boundFunction({ body, params }: ArrowFunctionExpression): Expression {
	const fn = b.FunctionExpression({
		async: true,
		params,
		body: body?.type === 'BlockStatement' ? body : blockStatementNode([returnStatementNode(body)]),
	});
	return callNode(memberNode(fn, 'bind'), [b.ThisExpression({})]);
}

/** Framework functions a phone's script runs, as the host service that stands in for each (`globalThis.__marklessHost.<name>`). */
const HOST_FUNCTIONS: Readonly<Record<string, ReadonlyArray<string>>> = {
	'@markless/router': ['navigate'],
};
const hostNode = () => member(identifierNode('globalThis'), '__marklessHost');

/** The host service a framework import stands for in a script, or undefined when a script cannot run it. */
const hostFunctionOf = ({ kind, name, specifier }: ImportEntry): Expression | undefined =>
	kind === 'named' && name && HOST_FUNCTIONS[specifier]?.includes(name)
		? member(hostNode(), name)
		: undefined;

/**
 * `location.current()`: a call on a `@markless/device` export that the device makes, as `[call, the export's stand-in]`.
 * Any other use of the export (a value such as `location.access`, a device object's maker) is left to the caller.
 */
function deviceCallOf(
	semantic: ModuleSemantics,
	node: Node,
	{ kind, name, specifier }: ImportEntry,
): readonly [call: string, standIn: Expression] | undefined {
	if (kind !== 'named' || specifier !== DEVICE_MODULE || !name) return undefined;
	const call = `${name}.${methodCalledOn(semantic, node)}`;
	if (
		!Object.hasOwn(DEVICE_CALLS, call) ||
		'object' in DEVICE_CALLS[call as keyof typeof DEVICE_CALLS]
	)
		return undefined;
	return [call, member(member(hostNode(), 'devices'), name)];
}

type NamedRead = { readonly read: MemberExpression; readonly name: string };

/** `node.name`: the member read straight off a node by name, when it is. */
function memberOn(semantic: ModuleSemantics, node: Node): NamedRead | undefined {
	const read = semantic.parentOf(node);
	if (read?.type !== 'MemberExpression' || read.object !== node) return undefined;
	const name = propertyName(read);
	return name === undefined ? undefined : { read, name };
}

/** `name.method(...)`: the method a reference is the object of a call to, when it is one. */
function methodCalledOn(semantic: ModuleSemantics, node: Node): string | undefined {
	const method = memberOn(semantic, node);
	const called = method && semantic.parentOf(method.read);
	return called?.type === 'CallExpression' && called.callee === method?.read
		? method.name
		: undefined;
}

/** The member a reference reads by name (`toasts.queue`), or undefined when it is used otherwise. */
function memberReadOn(semantic: ModuleSemantics, node: Node): string | undefined {
	const call = semantic.parentOf(node);
	// A shared accessor called with no arguments and read at once: `toasterState().dismiss(id)`.
	const accessed =
		call?.type === 'CallExpression' && call.callee === node && call.arguments.length === 0;
	return memberOn(semantic, accessed ? call : node)?.name;
}

/** The names every use so far gives, with one more; undefined once a use gives none. */
const withName = (
	known: { readonly names?: ReadonlyArray<string> } | undefined,
	name: string | undefined,
): string[] | undefined =>
	(!known || known.names) && name !== undefined
		? [...new Set([...(known?.names ?? []), name])]
		: undefined;

/** The import record a binding comes from, when it is a value import. */
function importOf(semantic: ModuleSemantics, binding: ModuleBinding): ImportEntry | undefined {
	if (!binding.has(BindingFlags.Import) || binding.has(BindingFlags.TypeImport)) return undefined;
	return semantic.imports.find((entry) => entry.local?.id === binding.id);
}

/** The declarator, function or class that declares a binding, through destructuring patterns. */
function declaringNode(semantic: ModuleSemantics, binding: ModuleBinding) {
	const [name] = binding.declarations;
	for (let at = name && semantic.parentOf(name); at; at = semantic.parentOf(at))
		switch (at.type) {
			case 'VariableDeclarator':
			case 'FunctionDeclaration':
			case 'ClassDeclaration':
			case 'ImportDeclaration':
				return at;
			case 'ObjectPattern':
			case 'ArrayPattern':
			case 'Property':
			case 'AssignmentPattern':
			case 'RestElement':
				break;
			default:
				return undefined;
		}
	return undefined;
}

/** Whether a declarator's value is a call to a framework API (`state(0)`, `computed(...)`, `element()`). */
function isFrameworkCall(semantic: ModuleSemantics, init: Node | null): init is CallExpression {
	if (init?.type !== 'CallExpression') return false;
	let { callee } = init;
	while (callee.type === 'MemberExpression') callee = callee.object;
	const binding = callee.type === 'Identifier' && semantic.referenceOf(callee)?.binding;
	const entry = binding && importOf(semantic, binding);
	return !!entry && entry.specifier.startsWith(FRAMEWORK_PREFIX);
}

/** A component in TSUI: a function whose body is a template (`function App() @{ ... }`). */
const isComponent = (node: Node | undefined): boolean =>
	node?.type === 'FunctionDeclaration' && codeBlockOf(node) !== null;

/** Whether a declaration is one a script leaves out: a component, or framework state. */
const isLeftOut = (semantic: ModuleSemantics, declaring: Node | undefined): boolean =>
	isComponent(declaring) ||
	(declaring?.type === 'VariableDeclarator' && isFrameworkCall(semantic, declaring.init));

/** How the emitted code reaches each import binding: `__i[n].name`, or `__i[n]` for a namespace. */
function importSlots(semantic: ModuleSemantics) {
	const specifiers: string[] = [];
	const nodes: Node[] = [];
	const slot = (specifier: string, node: Node): number => {
		const known = specifiers.indexOf(specifier);
		if (known >= 0) return known;
		nodes.push(node);
		return specifiers.push(specifier) - 1;
	};
	const byBinding = new Map<number, { readonly slot: number; readonly name: string | null }>();
	for (const { kind, local, name, node, specifier, typeOnly } of semantic.imports) {
		if (typeOnly || !local || isFrameworkImport(specifier)) continue;
		if (kind !== 'named' && kind !== 'namespace') continue;
		byBinding.set(local.id, {
			slot: slot(specifier, node),
			name: kind === 'namespace' ? null : (name ?? 'default'),
		});
	}
	for (const { node, specifier, typeOnly } of semantic.exports)
		if (!typeOnly && specifier && !isFrameworkImport(specifier)) slot(specifier, node);
	return {
		specifiers,
		nodes,
		slot,
		of: (binding: ModuleBinding) => byBinding.get(binding.id),
	};
}
type ImportSlots = ReturnType<typeof importSlots>;

const importedValue = ({ name, slot }: SemanticScriptImportUse): Expression => {
	const module = member(identifierNode('__i'), slot);
	return name === null ? module : member(module, name);
};

/** A statement control never falls out of: a `return` or `throw`, or a block ending in one. */
function exits(statement: Node | undefined): boolean {
	if (statement?.type === 'BlockStatement') return exits(statement.body.at(-1));
	return statement?.type === 'ReturnStatement' || statement?.type === 'ThrowStatement';
}

/**
 * Whether a read of the global `name` runs only past a test that found it defined (`typeof name` or
 * `typeof globalThis.name` against 'undefined', `'name' in globalThis`, joined by `!`, `&&` and `||`), or inside a `try`
 * whose `catch` in the same function answers the error a missing name throws.
 */
function guardedByTypeof(semantic: ModuleSemantics, node: Node, name: string): boolean {
	const proves = (test: Node, outcome: boolean) =>
		testProvesGlobalDefined(semantic, test, name, outcome);
	let sameFunction = true;
	for (
		let child = node, parent = semantic.parentOf(node);
		parent;
		child = parent, parent = semantic.parentOf(parent)
	) {
		if (isFunctionNode(child)) sameFunction = false;
		if (parent.type === 'IfStatement' || parent.type === 'ConditionalExpression') {
			if (
				(child === parent.consequent && proves(parent.test, true)) ||
				(child === parent.alternate && proves(parent.test, false))
			)
				return true;
		} else if (parent.type === 'LogicalExpression' && child === parent.right) {
			if (
				(parent.operator === '&&' && proves(parent.left, true)) ||
				(parent.operator === '||' && proves(parent.left, false))
			)
				return true;
		} else if (parent.type === 'TryStatement') {
			if (sameFunction && child === parent.block && parent.handler) return true;
		} else if (parent.type === 'BlockStatement' || parent.type === 'Program') {
			const body: Node[] = parent.body;
			if (
				body
					.slice(0, body.indexOf(child))
					.some(
						(statement) =>
							statement.type === 'IfStatement' &&
							!statement.alternate &&
							proves(statement.test, false) &&
							exits(statement.consequent),
					)
			)
				return true;
		}
	}
	return false;
}

/** Whether `node` sits inside a function within `root` (or `root` is one), so it runs only when that function is called. */
function insideFunction(semantic: ModuleSemantics, node: Node, root: Node): boolean {
	for (let at: Node | null = node; at; at = semantic.parentOf(at)) {
		if (isFunctionNode(at)) return true;
		if (at === root) return false;
	}
	return false;
}

function globalOf(
	semantic: ModuleSemantics,
	{ name, node }: Reference,
	filename: string,
): SemanticScriptGlobal {
	const read = memberOn(semantic, node);
	const property = GLOBAL_OBJECTS.has(name) ? read?.name : undefined;
	// `globalThis.X` is a read of X: its `typeof`, the tests that guard it and a `new` of it are X's.
	const value = property && read ? read.read : node;
	const around = semantic.parentOf(value);
	const reach =
		around?.type === 'UnaryExpression' && around.operator === 'typeof'
			? 'typeof'
			: guardedByTypeof(semantic, value, property ?? name)
				? 'ifPresent'
				: 'read';
	const constructedWithArguments =
		around?.type === 'NewExpression' && around.callee === value && around.arguments.length > 0;
	return {
		name,
		span: spanOf(node, filename),
		reach,
		...(property ? { property } : {}),
		...(read ? { member: read.name } : {}),
		...(constructedWithArguments ? { constructedWithArguments: true } : {}),
	};
}

type Unsupported = { readonly construct: string; readonly span: SourceSpan };

/** Constructs type erasure cannot keep (`enum`, `namespace`), and markup, which no script runs. */
function unsupportedIn(root: Node, filename: string, classes: ScriptClasses): Unsupported[] {
	const found: Unsupported[] = [];
	const visit = (from: Node): void =>
		walk(from, {
			enter(node, path) {
				const stop = (construct: string) =>
					found.push({ construct, span: spanOf(node, filename) });
				if (node.type.startsWith('JSX')) {
					stop('markup');
					return path.skip();
				}
				const branch = takenBranch(node);
				if (branch) {
					if (branch.taken) visit(branch.taken);
					return path.skip();
				}
				if (clientEnvValue(node) !== undefined) return path.skip();
				const meta = metaPath(node);
				if (meta) {
					stop(`\`${meta}\``);
					return path.skip();
				}
				if (node.type === 'ImportExpression') stop('a dynamic `import()`');
				if (is.Class(node)) {
					const lowering = classes === 'lower' && classLoweringStop(node);
					if (lowering)
						stop(
							`${lowering}, which the Android build cannot lower to the functions Hermes runs`,
						);
					if (parameterPropertiesUnwritable(node))
						stop(
							'a parameter property in a derived class whose constructor calls `super(...)` inside another statement',
						);
				}
				if (node.type === 'TSEnumDeclaration') stop('an `enum`');
				if (node.type === 'TSModuleDeclaration') stop('a `namespace`');
			},
		});
	visit(root);
	return found;
}

/** What a piece of script reaches outside itself, taken reference by reference, and how it prints. */
function scriptUses(
	semantic: ModuleSemantics,
	filename: string,
	classes: ScriptClasses,
	slots: ImportSlots,
) {
	/** What is printed in place of a node the author wrote. */
	const replaced = new Map<Node, Node>();
	const imports = new Map<string, SemanticScriptImportUse>();
	const framework: SemanticScriptFunction['framework'][number][] = [];
	const navigates: SourceSpan[] = [];
	const devices: SemanticScriptDeviceCall[] = [];
	const unsupported: Unsupported[] = [];
	return {
		replaced,
		imports,
		framework,
		navigates,
		devices,
		unsupported,
		/** Whether a reference reads a function's own `arguments`, which only code the script carries has as the web does. */
		takeArguments(reference: Reference, carried: Node): boolean {
			const use = argumentsUseOf(reference);
			if (!use) return false;
			// The phone rewrites an async arrow as an async function, which would read its own `arguments` instead.
			const stop = !within(use.owner, carried)
				? '`arguments` of a function the phone does not run as part of this script'
				: use.inAsyncArrow
					? "an async arrow that reads its enclosing function's `arguments`"
					: null;
			if (stop) unsupported.push({ construct: stop, span: spanOf(reference.node, filename) });
			return true;
		},
		/** Takes a use of an import; false when the name is the module's own. */
		takeImport({ name, node }: Reference, binding: ModuleBinding): boolean {
			const entry = importOf(semantic, binding);
			const span = spanOf(node, filename);
			const service = entry && hostFunctionOf(entry);
			if (service) {
				replaced.set(node, service);
				navigates.push(span);
				return true;
			}
			const device = entry && deviceCallOf(semantic, node, entry);
			if (device) {
				replaced.set(node, device[1]);
				devices.push({ call: device[0], span });
				return true;
			}
			if (entry && isFrameworkImport(entry.specifier)) {
				framework.push({ name, source: entry.specifier, span });
				return true;
			}
			const slot = slots.of(binding);
			if (!slot) return false;
			replaced.set(node, importedValue(slot));
			const key = `${slot.slot}\0${slot.name}`;
			const known = imports.get(key);
			// `toaster.say(...)`: only the members read reach the script, so a namespace's other exports stay out.
			const members = withName(
				known && { names: known.members },
				memberReadOn(semantic, node),
			);
			imports.set(key, { ...slot, ...(members ? { members } : {}) });
			return true;
		},
		print(node: Node): string {
			unsupported.push(...unsupportedIn(node, filename, classes));
			return printJavaScript(scriptCopy(node, replaced, classes), PRINT).code.trim();
		},
	};
}

type ScriptFunctionInput = {
	readonly semantic: ModuleSemantics;
	readonly filename: string;
	readonly classes: ScriptClasses;
	/** Where the analyzer found a component calling a shared() definition (`store()`), by start offset. */
	readonly sharedCalls: ReadonlySet<number>;
};

/**
 * A handler's or computed's JavaScript: the function itself, the component-local declarations it uses (helpers, consts)
 * before it, names of the component's state, props and rows read through `__s`, imports through `__i`. `kind` is 'value'
 * for one read while rendering, whose code returns a function that gives it, and 'method' for a shared factory's, whose
 * parameters are its arguments rather than an event.
 */
function scriptFunctionOf(
	root: Node,
	kind: 'function' | 'value' | 'method',
	{ classes, filename, semantic, sharedCalls }: ScriptFunctionInput,
): SemanticScriptFunction {
	const uses = scriptUses(semantic, filename, classes, importSlots(semantic));
	const parts: Node[] = [root];
	const inlined = new Set<Node>();
	const names = new Map<string, SemanticScriptFunction['names'][number]>();
	const globals: SemanticScriptGlobal[] = [];
	const moduleNames = new Set<string>();
	for (const part of parts) {
		const dead = deadIn(part);
		for (const reference of semantic.references) {
			const { binding, node } = reference;
			if (reference.inTypePosition || !within(node, part)) continue;
			if (dead.some((branch) => within(node, branch))) continue;
			if (!binding) {
				if (!uses.takeArguments(reference, part))
					globals.push(globalOf(semantic, reference, filename));
				continue;
			}
			const [declared] = binding.declarations;
			if (declared && parts.some((other) => within(declared, other))) continue;
			if (uses.takeImport(reference, binding)) continue;
			const declaring = declaringNode(semantic, binding);
			const leftOut = isLeftOut(semantic, declaring);
			if (binding.scope.id === semantic.rootScope.id && !leftOut) {
				moduleNames.add(binding.name);
				continue;
			}
			const inline =
				!leftOut &&
				!binding.has(BindingFlags.Parameter) &&
				!binding.has(BindingFlags.CatchVariable) &&
				(declaring?.type === 'FunctionDeclaration' ||
					declaring?.type === 'ClassDeclaration' ||
					(declaring?.type === 'VariableDeclarator' &&
						!!declaring.init &&
						!sharedCalls.has(declaring.init.start)));
			if (inline) {
				if (!inlined.has(declaring)) {
					inlined.add(declaring);
					parts.push(declaring);
				}
				continue;
			}
			uses.replaced.set(node, memberNode(identifierNode('__s'), binding.name));
			const known = names.get(binding.name);
			const calledOnly = withName(
				known && { names: known.calledOnly },
				methodCalledOn(semantic, node),
			);
			const membersOnly = withName(
				known && { names: known.membersOnly },
				memberReadOn(semantic, node),
			);
			names.set(binding.name, {
				name: binding.name,
				written: (known?.written ?? false) || reference.isWrite,
				span: known?.span ?? spanOf(node, filename),
				...(calledOnly ? { calledOnly } : {}),
				...(membersOnly ? { membersOnly } : {}),
			});
		}
	}
	const parameter = isFunctionNode(root) && kind !== 'method' ? root.params[0] : undefined;
	const event = parameter?.type === 'Identifier' ? semantic.bindingOf(parameter) : null;
	const deadInRoot = deadIn(root);
	const eventReads = (event?.references ?? []).flatMap(({ node }) => {
		if (deadInRoot.some((branch) => within(node, branch))) return [];
		const path: string[] = [];
		let at: Node = node;
		for (let next = memberOn(semantic, at); next; next = memberOn(semantic, at)) {
			path.push(next.name);
			at = next.read;
		}
		return { path, span: spanOf(at, filename) };
	});
	const declarations = [...inlined]
		.sort((first, second) => first.start - second.start)
		.map((node) => {
			if (node.type !== 'VariableDeclarator') return uses.print(node);
			const declaration = semantic.parentOf(node);
			const kind = declaration?.type === 'VariableDeclaration' ? declaration.kind : 'const';
			return uses.print(b.VariableDeclaration({ kind, declarations: [node] }));
		});
	const value = `return (${uses.print(root)});`;
	return {
		code: [...declarations, kind === 'value' ? `return function () {\n${value}\n};` : value].join(
			'\n',
		),
		names: [...names.values()],
		module: [...moduleNames],
		imports: [...uses.imports.values()],
		...(event ? { event: eventReads } : {}),
		globals,
		framework: uses.framework,
		navigates: uses.navigates,
		devices: uses.devices,
		span: spanOf(root, filename),
		unsupported: uses.unsupported,
	};
}

/**
 * The module's top-level code as a script module, one statement at a time, so a build keeps only what its script
 * functions reach. Components and top-level framework state are left out (a script reaches state through `__s`);
 * imports become `__i[n]`; each export is a getter on `exports`, so a cycle sees live values as ES modules do.
 */
function scriptModuleOf(
	semantic: ModuleSemantics,
	filename: string,
	classes: ScriptClasses,
	lacking: LackingGlobals | undefined,
): SemanticScriptModule {
	const slots = importSlots(semantic);
	const dependency = dependencyPath(filename);
	const moduleBindings = semantic.bindings.filter(
		(binding) => binding.scope.id === semantic.rootScope.id,
	);
	const leftOut = new Set(
		moduleBindings.filter((binding) => isLeftOut(semantic, declaringNode(semantic, binding))),
	);
	const statements: SemanticScriptStatement[] = [];
	const exports: SemanticScriptExport[] = [];
	const describe = (
		node: Node,
		declares: string[],
		effect: boolean,
		range: Node = node,
	): void => {
		const uses = scriptUses(semantic, filename, classes, slots);
		const moduleNames = new Set<string>();
		const globals: SemanticScriptGlobal[] = [];
		const dropped: SemanticScriptStatement['dropped'][number][] = [];
		const dead = deadIn(node);
		for (const reference of semantic.references) {
			const { binding, node: at } = reference;
			if (reference.inTypePosition || !within(at, range)) continue;
			if (dead.some((branch) => within(at, branch))) continue;
			if (!binding) {
				if (uses.takeArguments(reference, range)) continue;
				let global = globalOf(semantic, reference, filename);
				// A bare read in dependency code of a global the phone lacks reads a stand-in that throws, naming the line.
				if (
					dependency &&
					global.reach === 'read' &&
					global.property === undefined &&
					lacking?.lacks(global.name)
				) {
					const line = lacking.source.slice(0, global.span.start).split('\n').length;
					uses.replaced.set(at, lackingGlobal(global.name, `${dependency}:${line}`));
					global = { ...global, standIn: true };
				}
				globals.push(insideFunction(semantic, at, range) ? { ...global, deferred: true } : global);
				continue;
			}
			if (uses.takeImport(reference, binding)) continue;
			if (leftOut.has(binding))
				dropped.push({ name: reference.name, span: spanOf(at, filename) });
			else if (
				binding.scope.id === semantic.rootScope.id &&
				!declares.includes(binding.name)
			)
				moduleNames.add(binding.name);
		}
		statements.push({
			code: uses.print(node),
			declares,
			uses: [...moduleNames],
			imports: [...uses.imports.values()],
			effect,
			globals,
			dropped,
			framework: uses.framework,
			navigates: uses.navigates,
			devices: uses.devices,
			unsupported: uses.unsupported,
		});
	};
	const declaredNames = (node: Node): string[] =>
		moduleBindings
			.filter((binding) => binding.declarations.some((name) => within(name, node)))
			.map((binding) => binding.name);
	for (const statement of semantic.program.body) {
		if (statement.type === 'ImportDeclaration' || statement.type === 'ExportAllDeclaration')
			continue;
		const declaration =
			statement.type === 'ExportNamedDeclaration' ||
			statement.type === 'ExportDefaultDeclaration'
				? statement.declaration
				: statement;
		if (!declaration || isComponent(declaration) || declaration.type.startsWith('TS')) continue;
		if (declaration.type === 'VariableDeclaration') {
			for (const declarator of declaration.declarations)
				if (!isFrameworkCall(semantic, declarator.init))
					describe(
						{ ...declaration, declarations: [declarator] },
						declaredNames(declarator),
						false,
					);
			continue;
		}
		const named =
			(declaration.type === 'FunctionDeclaration' || declaration.type === 'ClassDeclaration') &&
			declaration.id;
		if (statement.type === 'ExportDefaultDeclaration' && !named) {
			const value =
				declaration.type === 'FunctionDeclaration'
					? { ...declaration, type: 'FunctionExpression' }
					: declaration.type === 'ClassDeclaration'
						? { ...declaration, type: 'ClassExpression' }
						: declaration;
			describe(
				declarationNode('var', '__default', value as Expression),
				['__default'],
				false,
				declaration,
			);
			exports.push({ name: 'default', local: '__default' });
			continue;
		}
		const declares = declaredNames(declaration);
		describe(declaration, declares, declares.length === 0);
	}
	for (const entry of semantic.exports) {
		const { fromName, kind, local, node, specifier } = entry;
		if (entry.typeOnly || (specifier && isFrameworkImport(specifier))) continue;
		const name = entry.name ?? 'default';
		if (kind === 'named') {
			// `import { x } from './a'; export { x }`: the import is a slot, not a statement, so export it from that slot.
			const imported = local && slots.of(local);
			if (imported) {
				exports.push({ name, slot: imported.slot, from: imported.name });
				continue;
			}
			if (!local || leftOut.has(local) || !local.has(BindingFlags.ValueSpace)) continue;
			if (
				name === 'default' &&
				exports.some((known) => 'name' in known && known.name === 'default')
			)
				continue;
			exports.push({ name, local: local.name });
		} else if (kind === 'reExport' && specifier)
			exports.push({ name, slot: slots.slot(specifier, node), from: fromName ?? 'default' });
		else if (kind === 'namespace' && specifier)
			exports.push({ name: entry.name ?? '', slot: slots.slot(specifier, node), from: null });
		else if (kind === 'star' && specifier)
			exports.push({ star: slots.slot(specifier, node) });
	}
	const flags = semantic.moduleFlags;
	return {
		imports: slots.specifiers.map((specifier, index) => ({
			specifier,
			span: spanOf(slots.nodes[index]!, filename),
		})),
		statements,
		exports,
		...(flags.usesRequire || flags.usesModule || flags.usesExports ? { commonjs: true } : {}),
	};
}

/** The outermost node written exactly over `span`. */
function nodeOver(semantic: ModuleSemantics, span: SourceSpan): Node | undefined {
	const at = semantic.nodeAt(span.start);
	let found: Node | undefined;
	if (!at) return undefined;
	for (const node of semantic.ancestors(at)) {
		if (
			node.start === span.start &&
			node.end === span.end &&
			node.type !== 'JSXExpressionContainer'
		)
			found = node;
		if (node.start < span.start || node.end > span.end) break;
	}
	return found;
}

/**
 * A native build's script facts for one module, from the module's own analysis: what the native pass asks for, found
 * by the places the semantic graph records. The web build never loads this.
 */
export function scriptFactsOf(
	source: string,
	filename: string,
	classes: ScriptClasses = 'lower',
	/** The start of each `store()` call the analyzer read as a shared instance: its local is bound, not re-run. */
	sharedCalls: ReadonlySet<number> = new Set(),
) {
	const semantic = moduleSemantics(source, filename);
	const input = { semantic, filename, classes, sharedCalls };
	let module: SemanticScriptModule | undefined;
	/** The first argument of the framework call (`computed(...)`, `state(...)`) bound to `name` in `component`. */
	const frameworkArgument = (component: string | undefined, name: string): Node | undefined => {
		for (const binding of semantic.bindings) {
			if (binding.name !== name) continue;
			const declaring = declaringNode(semantic, binding);
			if (
				declaring?.type !== 'VariableDeclarator' ||
				!isFrameworkCall(semantic, declaring.init)
			)
				continue;
			let owner: string | undefined;
			for (const node of semantic.ancestors(declaring))
				if (node.type === 'FunctionDeclaration' && isComponent(node)) {
					owner = node.id?.name;
					break;
				}
			if ((owner ?? '') === (component ?? '')) return declaring.init.arguments[0];
		}
		return undefined;
	};
	return {
		/** A handler written at `span`: an inline function, or the name of one. */
		handler: (span: SourceSpan): SemanticScriptFunction | undefined => {
			const node = nodeOver(semantic, span);
			return node && scriptFunctionOf(node, 'function', input);
		},
		/** A shared factory's method written at `span` (its property). */
		method: (span: SourceSpan): SemanticScriptFunction | undefined => {
			const node = nodeOver(semantic, span);
			return node?.type === 'Property'
				? scriptFunctionOf(node.value, 'method', input)
				: undefined;
		},
		/** A value the template reads, written at `span`. */
		value: (span: SourceSpan): SemanticScriptFunction | undefined => {
			const node = nodeOver(semantic, span);
			return node && scriptFunctionOf(node, 'value', input);
		},
		/** The list a `@for` iterates, found from where its row element is written. */
		forList: (rowSpan: SourceSpan): SemanticScriptFunction | undefined => {
			const at = semantic.nodeAt(rowSpan.start);
			if (!at) return undefined;
			for (const node of semantic.ancestors(at))
				if (node.type === 'JSXForExpression')
					return scriptFunctionOf(node.right, 'value', input);
			return undefined;
		},
		/** The function a `computed(...)` is given, written at `span` (a shared factory's returned `path: computed(...)`). */
		computedAt: (span: SourceSpan): SemanticScriptFunction | undefined => {
			const node = nodeOver(semantic, span);
			return node && scriptFunctionOf(node, 'function', input);
		},
		/** The function of `computed(...)` bound to `name` in `component` (module level when there is none). */
		computed: (
			component: string | undefined,
			name: string,
		): SemanticScriptFunction | undefined => {
			const fn = frameworkArgument(component, name);
			return fn && scriptFunctionOf(fn, 'function', input);
		},
		/** The first value of `state(...)` bound to `name` in `component` (module level when there is none), as a value. */
		stateSeed: (
			component: string | undefined,
			name: string,
		): SemanticScriptFunction | undefined => {
			const seed = frameworkArgument(component, name);
			return seed && scriptFunctionOf(seed, 'value', input);
		},
		/**
		 * A call to `name`, a function this module declares or imports from app code, with the arguments the caller passes as
		 * the array `__s.args`; none for a component, framework state or a framework import.
		 */
		moduleCall: (name: string): SemanticScriptFunction | undefined => {
			const binding = semantic.bindings.find(
				(candidate) =>
					candidate.name === name && candidate.scope.id === semantic.rootScope.id,
			);
			if (!binding) return undefined;
			const imported = importSlots(semantic).of(binding);
			const declaring = imported
				? binding.declarations[0]
				: importOf(semantic, binding)
					? undefined
					: declaringNode(semantic, binding);
			if (!declaring || isLeftOut(semantic, declaring)) return undefined;
			const callee = imported
				? printJavaScript(importedValue(imported), PRINT).code.trim()
				: name;
			const span = spanOf(declaring, filename);
			return {
				code: `return function () {\nreturn ${callee}.apply(undefined, __s.args);\n};`,
				names: [{ name: 'args', written: false, span }],
				module: imported ? [] : [name],
				imports: imported ? [imported] : [],
				globals: [],
				framework: [],
				navigates: [],
				devices: [],
				span,
				unsupported: [],
			};
		},
		/** `lacks`: the globals a phone's engine lacks, which dependency code reads through a stand-in that throws. */
		module: (lacks?: (name: string) => boolean): SemanticScriptModule =>
			(module ??= scriptModuleOf(semantic, filename, classes, lacks && { lacks, source })),
	};
}

export type ScriptFacts = ReturnType<typeof scriptFactsOf>;
