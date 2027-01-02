import type { Node } from '@markless/yuku/yuku';
import { getIdentifierName } from '../../ast/nodes.ts';
import { importedModule } from '../../ast/tsrx.ts';
import type { SemanticGraphDiagnostic, SemanticModuleImport } from '../../artifacts.ts';
import { canNameComponent, detailsOf, isMarkdownImport, sourceOfNamedImport } from '../../source-files.ts';
import { uiImportShapeDiagnostic } from './diagnostics.ts';
import type { ModuleSemantics } from './shared-ast.ts';

export type FrameworkApiName = 'state' | 'computed' | 'element' | 'shared' | 'storage';

const frameworkApiNames = new Set<FrameworkApiName>([
	'state',
	'computed',
	'element',
	'shared',
	'storage',
]);

export function frameworkApiSources(
	additionalSources: readonly string[] = [],
): ReadonlySet<string> {
	return new Set(['@markless/core', ...additionalSources]);
}

// These imports make compiler-rewritten APIs explicit in user code.
// A bare state() call is not enough; it must resolve to an import from markless.
export function collectImports(
	statements: ReadonlyArray<Node>,
	sources: ReadonlySet<string> = frameworkApiSources(),
): ReadonlyMap<string, FrameworkApiName> {
	const imports = new Map<string, FrameworkApiName>();

	for (const statement of statements) {
		if (statement.type !== 'ImportDeclaration') continue;
		const source = importedModule(statement);
		if (!source || !sources.has(source)) continue;

		for (const specifier of statement.specifiers) {
			if (specifier.type !== 'ImportSpecifier') continue;

			const imported = getIdentifierName(specifier.imported);
			if (isFrameworkApiName(imported)) imports.set(specifier.local.name, imported);
		}
	}

	return imports;
}

export function collectImportOrder(statements: ReadonlyArray<Node>): string[] {
	const order: string[] = [];
	for (const statement of statements) {
		if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type') continue;
		const source = importedModule(statement);
		if (source && !order.includes(source)) order.push(source);
	}
	return order;
}

export function collectModuleImports(
	statements: ReadonlyArray<Node>,
	sources: ReadonlySet<string> = frameworkApiSources(),
): ReadonlyArray<SemanticModuleImport> {
	const imports: SemanticModuleImport[] = [];

	for (const statement of statements) {
		if (statement.type !== 'ImportDeclaration') continue;
		const source = importedModule(statement);
		if (!source) continue;
		const declarationIsTypeOnly = statement.importKind === 'type';

		for (const specifier of statement.specifiers) {
			const localName = specifier.local.name;
			if (specifier.type !== 'ImportSpecifier') {
				imports.push({
					localName,
					source,
					kind: specifier.type === 'ImportDefaultSpecifier' ? 'default' : 'namespace',
					...(declarationIsTypeOnly ? { typeOnly: true as const } : {}),
				});
				continue;
			}

			const importedName = getIdentifierName(specifier.imported);
			if (!importedName) continue;
			if (sources.has(source) && isFrameworkApiName(importedName)) continue;
			const typeOnly = declarationIsTypeOnly || specifier.importKind === 'type';
			imports.push({
				localName,
				importedName,
				source: sourceOfNamedImport(source, importedName),
				kind: 'named',
				...(typeOnly ? { typeOnly: true as const } : {}),
			});
		}
	}

	return imports;
}

/**
 * `imports` with what code reads under a component's name told apart from its tag: a Markdown file's default import is its
 * component as `<Launch />`, and its details as `Launch.title`. `tagTargets` are the imports the module holds in an object
 * it takes tags from, and `passedOn` the ones it exports, which another module may use either way.
 */
export function importsByUse(
	imports: ReadonlyArray<SemanticModuleImport>,
	semantics: () => ModuleSemantics,
	tagTargets: ReadonlySet<string>,
	passedOn: ReadonlySet<string>,
): ReadonlyArray<SemanticModuleImport> {
	const usesOf = (name: string) => {
		const module = semantics();
		const uses = module.references.filter(
			({ binding, inTypePosition }) =>
				binding?.name === name && binding.scope === module.rootScope && !inTypePosition,
		);
		const tags = uses.filter(({ node }) => node.type === 'JSXIdentifier');
		return { drawn: tags.length > 0, read: uses.length > tags.length };
	};
	return imports.flatMap((entry) => {
		const isPost =
			isMarkdownImport(entry.source) &&
			(entry.kind === 'default' || entry.importedName === 'default');
		// A library's components may be drawn and read under one name as well, as a list of posts from a script is.
		if (entry.typeOnly || (!isPost && (canNameComponent(entry.source) || !/^[A-Z]/.test(entry.localName))))
			return [entry];
		const { drawn, read } = usesOf(entry.localName);
		if (!read) return [entry];
		const held = tagTargets.has(entry.localName) || passedOn.has(entry.localName);
		if (!isPost) return [drawn && !held ? { ...entry, readAsValue: true as const } : entry];
		const details: SemanticModuleImport = {
			localName: entry.localName,
			importedName: 'default',
			source: detailsOf(entry.source),
			kind: 'named',
			readAsValue: true,
		};
		return drawn || held ? [details, { ...entry, tagOnly: true as const }] : [details];
	});
}

/** The import a tag of this name draws. */
export function drawnImport(
	imports: ReadonlyArray<SemanticModuleImport>,
	name: string | null,
): SemanticModuleImport | undefined {
	const named = imports.filter(({ localName }) => localName === name);
	return named.find(({ tagOnly }) => tagOnly) ?? named[0];
}

export function collectUiImportShapeDiagnostics(input: {
	readonly statements: ReadonlyArray<Node>;
	readonly source: string;
	readonly filename: string;
}): ReadonlyArray<SemanticGraphDiagnostic> {
	const diagnostics: SemanticGraphDiagnostic[] = [];

	for (const statement of input.statements) {
		if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type') continue;
		const source = importedModule(statement);
		if (!source) continue;
		const { specifiers } = statement;

		if (source.startsWith('@markless/ui/')) {
			if (
				specifiers.length > 0 &&
				specifiers.every(
					(specifier) =>
						specifier.type === 'ImportSpecifier' && specifier.importKind === 'type',
				)
			)
				continue;
			const name = source.slice('@markless/ui/'.length).split('/')[0];
			if (!name) continue;
			diagnostics.push(
				uiImportShapeDiagnostic({
					statement,
					filename: input.filename,
					source: input.source,
					importSource: source,
					name,
				}),
			);
			continue;
		}

		if (source !== '@markless/ui') continue;
		const namespace = specifiers.find(
			(specifier) => specifier.type === 'ImportNamespaceSpecifier',
		);
		if (!namespace) continue;
		diagnostics.push(
			uiImportShapeDiagnostic({
				statement,
				filename: input.filename,
				source: input.source,
				importSource: source,
				name: namespace.local.name,
				namespace: true,
			}),
		);
	}

	return diagnostics;
}

/**
 * The imports an emitted module may carry. A type-only binding is erased before
 * anything runs, so carrying one emits a value import for a specifier the source
 * module may not export at all — a throw at module load rather than at first use.
 */
export function valueModuleImports<T extends { readonly typeOnly?: boolean; readonly tagOnly?: true }>(
	moduleImports: ReadonlyArray<T>,
): ReadonlyArray<T> {
	return moduleImports.filter((moduleImport) => moduleImport.typeOnly !== true && !moduleImport.tagOnly);
}

export function getFrameworkApiForCall(
	node: Node | undefined | null,
	imports: ReadonlyMap<string, FrameworkApiName>,
): FrameworkApiName | null {
	const callName = getCallName(node);
	if (!callName) return null;

	return imports.get(callName) ?? null;
}

export function getCallName(call: Node | undefined | null): string | null {
	return call?.type === 'CallExpression' ? getIdentifierName(call.callee) : null;
}

export function isFrameworkApiName(name: string | null): name is FrameworkApiName {
	return frameworkApiNames.has(name as FrameworkApiName);
}
