import type { Node } from 'yuku';
import type { PlainExportsArtifact, SemanticModuleImport } from '../artifacts.ts';
import { walkNode, type AnyNode } from '../ast/nodes.ts';
import { valueModuleImports } from './semantic-graph/imports.ts';
import { isClassInstanceValue } from './semantic-graph/collect-state.ts';
import { namesMutatedInModule } from './semantic-graph/constant-values.ts';
import { createSourceMemo, moduleSemantics, ownedModuleAst } from './semantic-graph/shared-ast.ts';
import { stripAuthoredStatements } from './public-render/authored-strip.ts';
import { emitValueImport, moduleScopeDeclarations } from './public-render/shared.ts';

type ModuleScopeEntry = {
	readonly names: ReadonlyArray<string>;
	/** Names of the file's own module scope the entry reads or writes. */
	readonly reads: ReadonlySet<string>;
	readonly importLocals: ReadonlySet<string>;
	readonly source: string;
};

type ModuleScopeFacts = {
	readonly entries: ReadonlyArray<ModuleScopeEntry>;
	/** Names whose value something in the file changes, or that hold an instance. */
	readonly changing: ReadonlySet<string>;
};

const factsMemo = createSourceMemo<ModuleScopeFacts>();

function moduleScopeFacts(source: string, filename: string): ModuleScopeFacts {
	return factsMemo(filename, source, () => {
		const module = moduleSemantics(source, filename);
		const root = module.rootScope;
		const entries = moduleScopeDeclarations(source, filename).map((declaration) => {
			const reads = new Set<string>();
			const importLocals = new Set<string>();
			for (const reference of module.references) {
				const binding = reference.binding;
				if (
					binding?.scope !== root ||
					reference.inTypePosition ||
					reference.node.start < declaration.start ||
					reference.node.end > declaration.end
				)
					continue;
				(binding.import ? importLocals : reads).add(binding.name);
			}
			return { names: declaration.names, reads, importLocals, source: declaration.source };
		});
		const declared = new Set(entries.flatMap((entry) => entry.names));
		const mutated = namesMutatedInModule(ownedModuleAst(module, source, filename));
		const changing = new Set([...mutated].filter((name) => declared.has(name)));
		for (const reference of module.references)
			if (reference.isWrite && reference.binding?.scope === root && declared.has(reference.name))
				changing.add(reference.name);
		const created = new Set<string>();
		for (const name of declared) {
			const declarator = root.find(name)?.declarations[0];
			const parent = declarator && (module.parentOf(declarator) as Node | null);
			const init = (parent as { readonly init?: AnyNode | null } | null | undefined)?.init;
			if (init && (isClassInstanceValue(init, () => module) || holdsOwnState(init)))
				changing.add(name);
			if (init?.type === 'CallExpression' && !callsGlobal(init, module)) created.add(name);
		}
		// What a call returned may keep something behind the methods it answers.
		for (const { binding, node } of module.references) {
			if (binding?.scope !== root || !created.has(binding.name)) continue;
			const member = module.parentOf(node);
			if (member?.type !== 'MemberExpression' || member.object !== node) continue;
			const call = module.parentOf(member);
			if (call?.type === 'CallExpression' && call.callee === member) changing.add(binding.name);
		}
		return { entries, changing };
	});
}

// `{ n: 0, bump() { this.n += 1; } }`: its methods can change it.
function holdsOwnState(init: AnyNode): boolean {
	let found = false;
	if (init.type === 'ObjectExpression')
		walkNode(init, (node) => {
			found ||= node.type === 'ThisExpression';
		});
	return found;
}

// `Object.freeze(…)`, `Number(…)`: nothing a file declares or imports made the value.
function callsGlobal(call: AnyNode, module: ReturnType<typeof moduleSemantics>): boolean {
	let callee = call.callee as AnyNode | undefined;
	while (callee?.type === 'MemberExpression') callee = callee.object as AnyNode | undefined;
	return (
		callee?.type === 'Identifier' &&
		module.references.some((reference) => reference.node.start === callee.start && !reference.binding)
	);
}

export function changesModuleScope(source: string, filename: string): boolean {
	return moduleScopeFacts(source, filename).changing.size > 0;
}

/**
 * The module-scope names several emitted modules must read from one copy: each
 * changing name that more than one of `readers` reaches or a top-level statement
 * touches, and every declaration that reads one.
 */
export function keptModuleScopeNames(
	source: string,
	filename: string,
	readers: ReadonlyArray<ReadonlySet<string>>,
	exported: ReadonlySet<string>,
): ReadonlySet<string> {
	const { entries, changing } = moduleScopeFacts(source, filename);
	if (changing.size === 0) return new Set();
	const reachedBy = readers.map((names) => reachedNames(entries, names));
	const statementNames = new Set(
		entries.flatMap((entry) => (entry.names.length === 0 ? [...entry.reads] : [])),
	);
	const exportedReach = reachedNames(entries, exported);
	const kept = new Set(
		[...changing].filter((name) => {
			const readerCount = reachedBy.filter((names) => names.has(name)).length;
			return (
				readerCount > 1 ||
				(readerCount === 1 && (statementNames.has(name) || exportedReach.has(name)))
			);
		}),
	);
	if (kept.size === 0) return kept;
	for (let grew = true; grew;) {
		grew = false;
		for (const entry of entries)
			if (
				entry.names.some((name) => !kept.has(name)) &&
				(entry.names.some((name) => kept.has(name)) || [...entry.reads].some((name) => kept.has(name)))
			) {
				for (const name of entry.names) kept.add(name);
				grew = true;
			}
	}
	return kept;
}

function reachedNames(
	entries: ReadonlyArray<ModuleScopeEntry>,
	from: ReadonlySet<string>,
): ReadonlySet<string> {
	return new Set(reachedEntries(entries, from).flatMap((entry) => entry.names));
}

// A statement runs with the module that holds a name it touches.
function reachedEntries(
	entries: ReadonlyArray<ModuleScopeEntry>,
	from: ReadonlySet<string>,
): ReadonlyArray<ModuleScopeEntry> {
	const names = new Set(from);
	const reached = new Set<ModuleScopeEntry>();
	for (let grew = true; grew;) {
		grew = false;
		for (const entry of entries) {
			if (reached.has(entry)) continue;
			const held = new Set([...reached].flatMap((candidate) => candidate.names));
			if (
				entry.names.length === 0
					? ![...entry.reads].some((name) => held.has(name))
					: !entry.names.some((name) => names.has(name))
			)
				continue;
			reached.add(entry);
			for (const name of entry.reads) names.add(name);
			grew = true;
		}
	}
	return entries.filter((entry) => reached.has(entry));
}

/** The code a module needs to export `names` of a file's module scope. */
export function moduleScopeExports(
	source: string,
	filename: string,
	moduleImports: ReadonlyArray<SemanticModuleImport>,
	names: PlainExportsArtifact['names'],
): PlainExportsArtifact {
	const { entries } = moduleScopeFacts(source, filename);
	const exportsReaching = new Map<string, Set<string>>();
	const imports = valueModuleImports(moduleImports);
	const importLocals = new Set<string>();
	for (const { exportName, localName } of names)
		for (const entry of reachedEntries(entries, new Set([localName])))
			for (const local of entry.importLocals) {
				importLocals.add(local);
				const from = imports.find((candidate) => candidate.localName === local)?.source;
				if (from) exportsReaching.set(from, (exportsReaching.get(from) ?? new Set()).add(exportName));
			}
	return {
		names,
		imports: imports.filter(({ localName }) => importLocals.has(localName)).map(emitValueImport),
		importSources: [...exportsReaching].map(([from, exportNames]) => ({
			source: from,
			exportNames: [...exportNames],
		})),
		declarations: reachedEntries(entries, new Set(names.map(({ localName }) => localName))).map(
			(entry) =>
				stripAuthoredStatements(entry.source, {
					filename,
					what: 'a module-scope declaration an export of the file reaches',
				}),
		),
	};
}
