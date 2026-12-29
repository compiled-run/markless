import type { Node, NodeType } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import type { FunctionNode } from '../../ast/nodes.ts';
import { patternIdentifiers } from '../../ast/patterns.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import { codeBlockOf } from '../../ast/tsrx.ts';
import type { SemanticGraphDependency } from '../../artifacts.ts';
import type { SourceSpan } from '../../diagnostics.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
} from '../../artifact-helpers/graph-paths.ts';
import { leadingName } from '../../artifact-helpers/names.ts';
import { collectGraphDependencies } from './collect-async.ts';
import { asyncBodyStatementReadDiagnostic } from './diagnostics.ts';
import { getFrameworkApiForCall } from './imports.ts';
import { readsServerOnlyProp } from './render-local-inline.ts';
import type { MutableSemanticGraphArtifact, WalkState } from './types.ts';

type BodyReads = {
	readonly componentName: string;
	readonly sourceSpan: SourceSpan;
	readonly source: string;
	readonly dependencies: ReadonlyArray<SemanticGraphDependency>;
	readonly serverOnlyPropName?: string;
};

export type BodyStatementReads = BodyReads &
	(
		| { readonly kind: 'statement'; readonly readsServerOnlyProp: boolean }
		| { readonly kind: 'constant'; readonly start: number; readonly names: ReadonlyArray<string>; readonly init: string }
	);

// Statements the render runs in place; declarations and the template are lowered elsewhere.
const RUNNING_STATEMENTS = [
	'ExpressionStatement',
	'IfStatement',
	'SwitchStatement',
	'ForStatement',
	'ForOfStatement',
	'ForInStatement',
	'WhileStatement',
	'DoWhileStatement',
	'TryStatement',
	'BlockStatement',
	'LabeledStatement',
	'ThrowStatement',
] as const satisfies readonly NodeType[];

export function collectBodyStatementReads(component: FunctionNode, state: WalkState): BodyStatementReads[] {
	const componentName = state.currentComponentName;
	if (!componentName) return [];
	const exportName = state.graph.components.find(
		(entry) => entry.name === componentName,
	)?.exportName;
	const serverOnlyPropName = state.serverOnlyProps.find(
		(declared) => declared.exportName === exportName,
	)?.propName;
	const statements: readonly Node[] = codeBlockOf(component)?.body ?? [];
	return statements.flatMap((statement): BodyStatementReads[] => {
		if (statement.type === 'VariableDeclaration')
			return statement.declarations.flatMap((declarator): BodyStatementReads[] => {
				const init = declarator.init;
				if (!init || getFrameworkApiForCall(init, state.frameworkApiImports)) return [];
				const dependencies = collectGraphDependencies(init, state, componentName, true);
				if (dependencies.length === 0) return [];
				const span = sourceSpan(declarator, state.filename);
				return [
					{
						kind: 'constant',
						componentName,
						sourceSpan: span,
						source: `${statement.kind} ${state.source.slice(span.start, span.end)}`,
						dependencies,
						...(serverOnlyPropName ? { serverOnlyPropName } : {}),
						start: declarator.start,
						names: patternIdentifiers(declarator.id).map(({ name }) => name),
						init: expressionSource(init, state.source),
					},
				];
			});
		if (!is.oneOf(statement, RUNNING_STATEMENTS)) return [];
		if (statement.type === 'ExpressionStatement' && statement.expression.type.startsWith('JSX')) return [];
		const span = sourceSpan(statement, state.filename);
		const dependencies = collectGraphDependencies(statement,state, componentName);
		if (dependencies.length === 0) return [];
		return [
			{
				kind: 'statement',
				componentName,
				sourceSpan: span,
				source: state.source.slice(span.start, span.end),
				dependencies,
				...(serverOnlyPropName ? { serverOnlyPropName } : {}),
				readsServerOnlyProp: dependencies.some((dependency) => readsServerOnlyProp(dependency, state)),
			},
		];
	});
}

// A body statement runs once, before any async value has settled, so it may read one only to decide the response.
export function collectResponseStatements(
	graph: MutableSemanticGraphArtifact,
	reads: ReadonlyArray<BodyStatementReads>,
): void {
	const asyncCapable = new Map(
		graph.graphBindings.flatMap((binding) =>
			binding.kind === 'computed' && binding.asyncCapable === true ? [[binding.id, binding] as const] : [],
		),
	);
	// The part of an async value a body constant names, as `const entry = loaded.entry` does.
	const asyncPart = (name: string, componentName: string) => {
		const aliases = semanticAliasMap(graph, null, componentName);
		if (!aliases.has(name)) return undefined;
		const resolved = resolveGraphPath(name, graphBindingMap(graph, null, componentName), aliases);
		return resolved && asyncCapable.has(resolved.binding.id) ? resolved : undefined;
	};
	for (const read of reads) {
		const asyncBindings = [
			...new Map(
				read.dependencies.flatMap((dependency) => {
					const binding = asyncCapable.get(dependency.graphNodeId);
					return binding && (binding.componentName === undefined || binding.componentName === read.componentName) ? [[binding.id, binding] as const] : [];
				}),
			).values(),
		];
		if (asyncBindings.length === 0) continue;
		if (read.kind === 'constant') {
			// A shared() value is read through its instance, which the body does have.
			const own = asyncBindings.find(({ sharedDefinitionId }) => sharedDefinitionId === undefined);
			if (!own) continue;
			if (read.names.every((name) => asyncPart(name, read.componentName))) {
				graph.asyncPartDeclarators = [...(graph.asyncPartDeclarators ?? []), read.start];
				continue;
			}
			graph.diagnostics.push(asyncBodyStatementReadDiagnostic(read, own));
			continue;
		}
		if (read.readsServerOnlyProp) {
			const asyncParts = [
				...new Set(read.dependencies.flatMap(({ source }) => leadingName(source) ?? [])),
			].flatMap((name) => {
				const part = asyncPart(name, read.componentName);
				return part ? [{ name, graphNodeId: part.binding.id, path: part.path }] : [];
			});
			graph.responseStatements = [
				...(graph.responseStatements ?? []),
				{
					componentName: read.componentName,
					sourceSpan: read.sourceSpan,
					asyncGraphNodeIds: asyncBindings.map((binding) => binding.id),
					...(asyncParts.length > 0 ? { asyncParts } : {}),
				},
			];
			continue;
		}
		graph.diagnostics.push(asyncBodyStatementReadDiagnostic(read, asyncBindings[0]!));
	}
}
