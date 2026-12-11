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

/** A call to an imported function. */
export type ImportedSetupCall = {
	readonly start: number;
	readonly end: number;
	readonly specifier: string;
	readonly exportName: string;
	readonly args: readonly unknown[];
};

/** A call to a function declared at the top level of the same module, with the module the build runs for it. */
export type LocalSetupCall = {
	readonly start: number;
	readonly end: number;
	readonly local: { readonly name: string; readonly module: string };
	readonly args: readonly unknown[];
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
	const calls: SetupCall[] = [];
	const refused: SetupCallRefusal[] = [];
	let module: AnalyzedModule;
	try {
		module = analyzeModule(source, { path: filename });
	} catch {
		return { calls, refused };
	}
	const nodes = findAll(module.program, 'CallExpression') as unknown as Ast[];
	const scan: ModuleScan = {
		module,
		source,
		constants: moduleConstants(module, source, filename),
		calleesByText: calleesByCallText(module, source, nodes),
		componentModule: TSRX_SOURCE_FILE.test(filename),
	};
	for (const node of nodes) {
		const callee = setupCallee(module, node);
		if (!callee) continue;
		const found = setupCallAt(scan, node, callee);
		if (typeof found === 'string')
			refused.push({ start: node.start, callee: calleeName(callee), reason: found });
		else calls.push(found);
	}
	return { calls, refused };
}

type ModuleScan = {
	readonly module: AnalyzedModule;
	readonly source: string;
	readonly constants: ModuleConstants;
	readonly calleesByText: Map<string, Set<number | string>>;
	readonly componentModule: boolean;
};

/** The candidate a call is, or why it is not one. */
function setupCallAt(scan: ModuleScan, node: Ast, callee: Callee): SetupCall | string {
	if (scan.componentModule && !insideComponent(scan.module, node))
		return 'it sits outside a component, in code the browser copies as written';
	const args = constantArguments(node, scan.constants);
	if (!args) return unknownArgumentReason(scan.module, firstUnknownArgument(node, scan.constants));
	if ((scan.calleesByText.get(scan.source.slice(node.start, node.end))?.size ?? 0) > 1)
		return 'the same call text names another function elsewhere in this module';
	if ('exportName' in callee) return { start: node.start, end: node.end, ...callee, args };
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
		start: node.start,
		end: node.end,
		local: { name: callee.local.name, module: moved.source },
		args,
	};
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

function firstUnknownArgument(call: Ast, constants: ModuleConstants): Ast {
	return (call.arguments as Ast[]).find(
		(argument) => argument.type === 'SpreadElement' || !argumentValue(argument, constants).ok,
	)!;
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

function constantArguments(call: Ast, constants: ModuleConstants): unknown[] | null {
	const values: unknown[] = [];
	for (const argument of call.arguments as Ast[]) {
		if (argument.type === 'SpreadElement') return null;
		const value = argumentValue(argument, constants);
		if (!value.ok) return null;
		values.push(value.value);
	}
	return values;
}
