import { DURABLE_ERROR_FIELDS } from '@markless/serializer';
import type { SemanticGraphBinding, SemanticGraphDependency } from '../../artifacts.ts';
import type { BinaryExpression, Node } from '@markless/yuku/yuku';
import { expressionSource } from '../../ast/source.ts';
import { catchErrorFieldLostDiagnostic } from './diagnostics.ts';
import type { GraphReadScope } from './composite-reads.ts';
import { inlineRenderLocals, type CatchErrorFields } from './render-local-inline.ts';
import type { WalkState } from './types.ts';

// Text joining a `@catch (error)` binding with graph reads reads the error from a cell each shown @catch arm writes.
export function catchErrorScope(
	errors: ReadonlyMap<string, string>,
	scope: GraphReadScope,
	state: WalkState,
): CaughtErrorScope | null {
	const bindings = new Map(scope.bindings);
	const cells: Array<{ readonly boundaryId: string; readonly cell: SemanticGraphBinding }> = [];
	for (const [name, boundaryId] of errors) {
		const cell = catchErrorCell(boundaryId, state);
		if (!cell) return null;
		bindings.set(name, cell);
		cells.push({ boundaryId, cell });
	}
	return {
		scope: { bindings, aliases: scope.aliases, catchErrors: true },
		keep: (parts, child) => {
			for (const { boundaryId, cell } of cells) keepCatchErrorCell(boundaryId, cell, state);
			const cellName = (graphNodeId: string) =>
				[...errors.keys()].find((name) => bindings.get(name)?.id === graphNodeId);
			for (const part of parts) {
				const test = part.instanceofs[0];
				const [lost] = part.reads.flatMap((read) => {
					const name = cellName(read.graphNodeId);
					if (name === undefined) return [];
					// A read of the whole error, as `(error as Error).message` is, loses only the fields it goes on to take.
					const fields = read.path.length > 0 ? [read.path[0]!] : (part.fields.get(name) ?? [null]);
					return fields
						.filter((field) => (field === null ? child !== undefined : !DURABLE_ERROR_FIELDS.has(field)))
						.map((field) => ({ name, field }));
				});
				if (!test && !lost) continue;
				const node = test ?? part.node;
				state.graph.diagnostics.push(
					catchErrorFieldLostDiagnostic({
						source: expressionSource(node, state.source) ?? '',
						binding: test ? expressionSource(test.left, state.source) : lost!.name,
						reads: test ? { instanceof: true } : lost!.field === null ? { whole: true } : { field: lost!.field },
						...(child ? { child } : {}),
						node,
						filename: state.filename,
					}),
				);
				return false;
			}
			return true;
		},
	};
}

type CaughtErrorScope = {
	readonly scope: GraphReadScope;
	// Keeps the error cells, and refuses the first part reading what the browser never gets back; false when refused.
	readonly keep: (parts: ReadonlyArray<CaughtErrorPart>, child?: string) => boolean;
};

export type CaughtErrorPart = {
	readonly node: Node;
	readonly reads: ReadonlyArray<{ readonly graphNodeId: string; readonly path: ReadonlyArray<string> }>;
	readonly instanceofs: ReadonlyArray<BinaryExpression>;
	readonly fields: CatchErrorFields;
};

export function computedReads(graphNodeId: string, state: WalkState): ReadonlyArray<SemanticGraphDependency> {
	return state.graph.graphBindings.find((binding) => binding.id === graphNodeId)?.dependencies ?? [];
}

function catchErrorCell(boundaryId: string, state: WalkState): SemanticGraphBinding | null {
	const boundary = state.graph.asyncBoundaries.find((candidate) => candidate.id === boundaryId);
	if (!boundary) return null;
	const kept = state.graph.graphBindings.find((binding) => binding.id === boundary.errorGraphNodeId);
	if (kept) return kept;
	const name = `marklessCatchError${boundaryId.slice(boundaryId.lastIndexOf(':') + 1)}`;
	return {
		id: `state:${name}`,
		name,
		kind: 'state',
		writable: false,
		valueKind: 'object',
		initialValue: null,
		initialValueKnown: true,
		...(state.currentComponentId ? { componentId: state.currentComponentId } : {}),
		...(boundary.componentName ? { componentName: boundary.componentName } : {}),
	};
}

function keepCatchErrorCell(boundaryId: string, cell: SemanticGraphBinding, state: WalkState): void {
	const boundary = state.graph.asyncBoundaries.find((candidate) => candidate.id === boundaryId);
	if (!boundary || boundary.errorGraphNodeId) return;
	boundary.errorGraphNodeId = cell.id;
	state.graph.graphBindings.push(cell);
}

// A component prop worked out from a `@catch (error)` binding resolves in a scope where the error reads the boundary's error cell.
export function catchErrorPropScope(
	expression: Node,
	scope: GraphReadScope,
	state: WalkState,
): (CaughtErrorScope & Pick<CaughtErrorPart, 'instanceofs' | 'fields'>) | null {
	const inlined = inlineRenderLocals(expression, state, { catchErrors: true });
	if (inlined.kind !== 'inlined' || inlined.catchErrors.size === 0 || inlined.definitions.length > 0)
		return null;
	const caught = catchErrorScope(inlined.catchErrors, scope, state);
	return caught
		? { ...caught, instanceofs: inlined.catchErrorInstanceofs, fields: inlined.catchErrorFields }
		: null;
}
