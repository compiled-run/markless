import type { ClassDeclaration, Expression, Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import {
	analyzeModule,
	parseModule,
	parserLanguageFor,
	type AnalyzedModule,
	type Program,
} from '../../js-ast.ts';

/** Scopes, bindings and references for one TSUI module, as the analyzer reports them. */
export type ModuleSemantics = AnalyzedModule;
import type { FunctionNode } from '../../ast/nodes.ts';

type OwnedAst = { readonly source: string; readonly filename: string; readonly ast: Program };

const ownedAsts = new WeakMap<object, OwnedAst>();

/**
 * The module AST for one owner's source — parsed on the first ask and handed
 * back unchanged after. Owner-scoped rather than global: the tree lives exactly
 * as long as the compile that asked for it, so nothing is retained between
 * compiles and no reader can be handed a tree an earlier compile edited.
 *
 * Every reader shares one tree. A caller that writes to the nodes it gets back
 * must keep its own `parseModule` call instead of using this.
 */
export function ownedProgram(owner: object, source: string, filename: string): Program {
	const owned = ownedAsts.get(owner);
	if (owned && owned.source === source && owned.filename === filename) return owned.ast;
	const ast = parseModule(source, filename);
	ownedAsts.set(owner, { source, filename, ast });
	return ast;
}

type SourceMemo<Value> = {
	(filename: string, source: string, compute: () => Value): Value;
	forget(source: string): void;
};

/**
 * A memo for a function whose whole answer is determined by `(filename, source)`.
 * Only plain data may be memoized through it — the entries outlive the compile
 * that filled them, so an AST node reaching a later compile through one would
 * carry any edit the first compile made.
 *
 * Bounded, least-recently-used first out: a build compiles each module under
 * several query variants, far apart in time.
 */
export function createSourceMemo<Value>(limit = 4): SourceMemo<Value> {
	// Keyed by the source string itself, whose hash the engine caches on it: a joined key was rebuilt and rehashed per call.
	const entries = new Map<string, Map<string, Value>>();
	let size = 0;
	const memo = (filename: string, source: string, compute: () => Value) => {
		const byFile = entries.get(source);
		if (byFile?.has(filename)) {
			entries.delete(source);
			entries.set(source, byFile);
			return byFile.get(filename) as Value;
		}
		const value = compute();
		if (byFile) {
			entries.delete(source);
			entries.set(source, byFile);
			byFile.set(filename, value);
		} else entries.set(source, new Map([[filename, value]]));
		size++;
		while (size > limit) {
			const [oldestSource, oldest] = entries.entries().next().value!;
			size -= oldest.size;
			entries.delete(oldestSource);
		}
		return value;
	};
	memo.forget = (source: string) => {
		size -= entries.get(source)?.size ?? 0;
		entries.delete(source);
	};
	return memo;
}

const moduleSemanticsMemo = createSourceMemo<ModuleSemantics>(256);

/** The analyzer's scope tables for a whole module. Callers only read the view. */
export function moduleSemantics(source: string, filename: string): ModuleSemantics {
	return moduleSemanticsMemo(filename, source, () =>
		analyzeModule(source, parserLanguageFor(filename)),
	);
}

export function forgetModuleSemantics(source: string): void {
	moduleSemanticsMemo.forget(source);
}

export type ModuleBinding = ModuleSemantics['bindings'][number];

const symbolsByDeclaration = new WeakMap<ModuleSemantics, ReadonlyMap<number, number>>();

/** The binding one of whose declarations is the name at `offset`. */
export function declaredSymbolAt(semantic: ModuleSemantics, offset: number): number | null {
	let byOffset = symbolsByDeclaration.get(semantic);
	if (!byOffset) {
		const index = new Map<number, number>();
		for (const binding of semantic.bindings)
			for (const { start } of binding.declarations)
				if (!index.has(start)) index.set(start, binding.id);
		symbolsByDeclaration.set(semantic, (byOffset = index));
	}
	return byOffset.get(offset) ?? null;
}

/** The binding whose first declaration is the name at `start`. */
export function bindingDeclaredAt(
	semantic: ModuleSemantics,
	start: number,
): ModuleBinding | undefined {
	const symbolId = declaredSymbolAt(semantic, start);
	const binding = symbolId === null ? undefined : semantic.bindings[symbolId];
	return binding?.declarations[0]?.start === start ? binding : undefined;
}

/** The initializer of the `const` a binding is; null for any other binding and for a destructured one. */
export function constInitializer(
	binding: ModuleBinding,
	semantic: ModuleSemantics,
): Expression | null {
	for (const name of binding.declarations) {
		const declarator = semantic.parentOf(name);
		if (declarator?.type !== 'VariableDeclarator' || declarator.id !== name) continue;
		const declaration = semantic.parentOf(declarator);
		if (declaration?.type === 'VariableDeclaration' && declaration.kind === 'const')
			return declarator.init;
	}
	return null;
}

/** The function or initializer written at a declared name; null for a parameter and for a destructured name. */
export function declaredValue(
	name: Node,
	semantic: ModuleSemantics,
): FunctionNode | Expression | null {
	const parent = semantic.parentOf(name);
	if (parent?.type === 'FunctionDeclaration' && parent.id === name) return parent;
	return parent?.type === 'VariableDeclarator' && parent.id === name ? parent.init : null;
}

/** The function or initializer a name stands for that is declared once and never written again. */
export function soleDefinition(
	{ declarations, references }: ModuleBinding,
	semantic: ModuleSemantics,
): FunctionNode | Expression | null {
	const [declared] = declarations;
	return declared && declarations.length === 1 && !references.some(({ isWrite }) => isWrite)
		? declaredValue(declared, semantic)
		: null;
}

type ModuleOrigin = { readonly specifier: string; readonly name: string };

/** The module an export passes on a name of, and that name: `*` for the whole module; undefined for one this module declares. */
export function exportOrigin(
	{ fromName, kind, local, specifier }: ModuleSemantics['exports'][number],
	semantic: ModuleSemantics,
): ModuleOrigin | undefined {
	if (specifier !== null) return { specifier, name: kind === 'reExport' ? (fromName ?? '*') : '*' };
	return local ? importOrigin(local, semantic) : undefined;
}

/** The module a name is imported from, and what it is called there: `*` for the whole module. */
export function importOrigin(
	binding: ModuleBinding,
	semantic: ModuleSemantics,
): ModuleOrigin | undefined {
	const entry = semantic.imports.find(({ local, typeOnly }) => local === binding && !typeOnly);
	return entry && { specifier: entry.specifier, name: entry.kind === 'named' ? (entry.name ?? '*') : '*' };
}

/** The class declaration a name stands for; null for any other binding. */
export function declaredClass(
	{ declarations: [name] }: ModuleBinding,
	semantic: ModuleSemantics,
): ClassDeclaration | null {
	const parent = name && semantic.parentOf(name);
	return parent?.type === 'ClassDeclaration' && parent.id === name ? parent : null;
}

/** A node with the casts and parentheses around it, which leave it the same value, and what holds the result. */
export function usedAs(
	semantic: ModuleSemantics,
	node: Node,
	throughChain = false,
): { readonly value: Node; readonly parent: Node | null } {
	let value = node;
	let parent = semantic.parentOf(value);
	while (
		(is.Wrapper(parent) ||
			parent?.type === 'TSInstantiationExpression' ||
			(throughChain && parent?.type === 'ChainExpression')) &&
		parent.expression === value
	) {
		value = parent;
		parent = semantic.parentOf(value);
	}
	return { value, parent };
}
