import { asNodes, type AnyNode } from '../../ast/nodes.ts';
import { sourceSpan } from '../../ast/source.ts';
import type { SemanticGraphDependency } from '../../artifacts.ts';
import type { SourceSpan } from '../../diagnostics.ts';
import { collectGraphDependencies } from './collect-async.ts';
import { asyncBodyStatementReadDiagnostic } from './diagnostics.ts';
import { readsServerOnlyProp } from './render-local-inline.ts';
import type { MutableSemanticGraphArtifact, WalkState } from './types.ts';

export type BodyStatementReads = {
	readonly componentName: string;
	readonly sourceSpan: SourceSpan;
	readonly source: string;
	readonly dependencies: ReadonlyArray<SemanticGraphDependency>;
	readonly serverOnlyPropName?: string;
	readonly readsServerOnlyProp: boolean;
};

// Statements the render runs in place; declarations and the template are lowered elsewhere.
const runningStatementTypes = new Set([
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
]);

export function collectBodyStatementReads(component: AnyNode, state: WalkState): BodyStatementReads[] {
	const componentName = state.currentComponentName;
	if (!componentName) return [];
	const exportName = state.graph.components.find(
		(entry) => entry.name === componentName,
	)?.exportName;
	const serverOnlyPropName = state.serverOnlyProps.find(
		(declared) => declared.exportName === exportName,
	)?.propName;
	return asNodes((component.body as AnyNode | undefined)?.body).flatMap((statement) => {
		if (!runningStatementTypes.has(statement.type ?? '')) return [];
		if (statement.type === 'ExpressionStatement' && isTemplate(statement.expression as AnyNode)) return [];
		const span = sourceSpan(statement, state.filename);
		if (!span) return [];
		const dependencies = collectGraphDependencies(statement, state, componentName);
		if (dependencies.length === 0) return [];
		return [
			{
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

function isTemplate(expression: AnyNode | undefined): boolean {
	const type = expression?.type ?? '';
	return type.startsWith('JSX') || type === 'Element' || type === 'Fragment';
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
		if (read.readsServerOnlyProp) {
			graph.responseStatements = [
				...(graph.responseStatements ?? []),
				{
					componentName: read.componentName,
					sourceSpan: read.sourceSpan,
					asyncGraphNodeIds: asyncBindings.map((binding) => binding.id),
				},
			];
			continue;
		}
		graph.diagnostics.push(asyncBodyStatementReadDiagnostic(read, asyncBindings[0]!));
	}
}
