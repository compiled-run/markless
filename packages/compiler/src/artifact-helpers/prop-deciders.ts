import { PROTOCOL_PROP_GRAPH_NODE_PREFIX, PROTOCOL_PROPS_GRAPH_NODE_ID } from '@markless/serializer';
import type { CompileTsrxModuleInput, SemanticComponentPropBinding, SemanticGraphArtifact } from '../artifacts.ts';
import { readsFollowedPageQuery } from '../passes/semantic-graph/page-query-reads.ts';

/** The props a graph value is computed from, `[]` for a constant, or null when state or anything else can move it. */
export function propsDeciding(
	graphNodeId: string,
	path: ReadonlyArray<string>,
	graph: Pick<SemanticGraphArtifact, 'graphBindings'>,
	seen = new Set<string>(),
): ReadonlyArray<string> | null {
	if (graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID) return path[0] === undefined ? null : [path[0]];
	if (graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX))
		return [graphNodeId.slice(PROTOCOL_PROP_GRAPH_NODE_PREFIX.length)];
	if (seen.has(graphNodeId)) return null;
	seen.add(graphNodeId);
	const binding = graph.graphBindings.find((candidate) => candidate.id === graphNodeId);
	if (binding?.kind !== 'computed' || binding.async) return null;
	const props = new Set<string>();
	for (const dependency of binding.dependencies ?? []) {
		const deciding = propsDeciding(dependency.graphNodeId, dependency.path, graph, seen);
		if (!deciding) return null;
		for (const prop of deciding) props.add(prop);
	}
	return [...props];
}

/** Whether a value `componentName` reads comes, itself or through sync computeds, from the query its page follows in place. */
export function derivesFromPageQuery(
	graphNodeId: string,
	path: ReadonlyArray<string>,
	componentName: string,
	graph: Pick<SemanticGraphArtifact, 'graphBindings' | 'components' | 'pageQueryInPlace'>,
	seen = new Set<string>(),
): boolean {
	if (graph.pageQueryInPlace !== true) return false;
	if (graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX)) {
		const name = graphNodeId.slice(PROTOCOL_PROP_GRAPH_NODE_PREFIX.length);
		return readsFollowedPageQuery(
			graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID ? path : [name, ...path],
			componentName,
			graph,
		);
	}
	if (seen.has(graphNodeId)) return false;
	seen.add(graphNodeId);
	const binding = graph.graphBindings.find((candidate) => candidate.id === graphNodeId);
	return (
		binding?.kind === 'computed' &&
		(binding.dependencies ?? []).some((dependency) =>
			derivesFromPageQuery(dependency.graphNodeId, dependency.path, componentName, graph, seen),
		)
	);
}

type Repeat = SemanticGraphArtifact['keyedRepeats'][number];
type RowGraph = Pick<SemanticGraphArtifact, 'graphBindings' | 'keyedRepeats'>;

/** The props a repeat's rows, and the rows enclosing them, are computed from; [] when constant, null when state can change them. */
export function rowsDecidedBy(repeat: Repeat, graph: RowGraph): ReadonlyArray<string> | null {
	const enclosing = repeat.enclosingRepeatId
		? graph.keyedRepeats.find((candidate) => candidate.id === repeat.enclosingRepeatId)
		: undefined;
	// A list with no graph node is never read again after load, so its rows never change.
	const own = repeat.collectionGraphNodeId
		? propsDeciding(repeat.collectionGraphNodeId, repeat.collectionPath, graph)
		: [];
	return enclosing ? joinDeciders(own, rowsDecidedBy(enclosing, graph)) : own;
}

export function joinDeciders(
	left: ReadonlyArray<string> | null,
	right: ReadonlyArray<string> | null,
): ReadonlyArray<string> | null {
	return left && right ? [...new Set([...left, ...right])] : null;
}

/** What a caller passes for one prop, by who can change it while the page is open. */
export type PassedProp =
	// `value` is set when the build knows what the caller passes;
	// `pageQuery` when it reads the query of a page that follows a query-only navigation in place.
	| { readonly kind: 'fixed'; readonly value?: { readonly value: unknown } }
	| { readonly kind: 'changing'; readonly source: string }
	| { readonly kind: 'forwarded'; readonly props: ReadonlyArray<string>; readonly source: string; readonly pageQuery?: true }
	| { readonly kind: 'unknown'; readonly source: string };

type PassingGraph = RowGraph & Pick<SemanticGraphArtifact, 'components' | 'pageQueryInPlace'>;

export function passedProp(
	prop: SemanticComponentPropBinding,
	graph: PassingGraph,
	caller: string,
	repeatIds: ReadonlyArray<string> = [],
): PassedProp {
	const row = rowValue(prop, graph, repeatIds);
	if (row !== undefined)
		return !row
			? { kind: 'changing', source: prop.source }
			: row.length === 0
				? { kind: 'fixed' }
				: { kind: 'forwarded', props: row, source: prop.source };
	switch (prop.kind) {
		case 'serializable':
			return 'value' in prop ? { kind: 'fixed', value: { value: prop.value } } : { kind: 'fixed' };
		case 'callback':
		case 'element-handle-id':
			return { kind: 'fixed' };
		case 'opaque':
			return prop.buildTimeValue
				? { kind: 'fixed', value: prop.buildTimeValue }
				: { kind: 'unknown', source: prop.source };
		case 'graph-reference':
		case 'spread': {
			if (prop.kind === 'graph-reference' && prop.graphBindingKind === 'element')
				return { kind: 'fixed' };
			if (prop.kind === 'spread' && prop.graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX))
				return { kind: 'forwarded', props: [], source: prop.source };
			const deciding = propsDeciding(prop.graphNodeId, prop.path, graph);
			if (!deciding) return { kind: 'changing', source: prop.source };
			return deciding.length === 0
				? { kind: 'fixed' }
				: {
						kind: 'forwarded',
						props: deciding,
						source: prop.source,
						...(derivesFromPageQuery(prop.graphNodeId, prop.path, caller, graph) ? { pageQuery: true as const } : {}),
					};
		}
		default:
			return { kind: 'unknown', source: (prop as { source?: string }).source ?? '' };
	}
}

// A value read off a @for row changes only when the list it comes from does; its key never does, since another key is another row.
function rowValue(
	prop: SemanticComponentPropBinding,
	graph: PassingGraph,
	repeatIds: ReadonlyArray<string>,
): ReadonlyArray<string> | null | undefined {
	if (prop.kind !== 'opaque' || prop.buildTimeValue || !prop.rowRead) return undefined;
	const { repeatId, path, index } = prop.rowRead;
	if (!repeatIds.includes(repeatId)) return undefined;
	const repeat = graph.keyedRepeats.find((candidate) => candidate.id === repeatId);
	if (!repeat) return undefined;
	if (
		!index &&
		!repeat.indexKey &&
		!repeat.keyParts &&
		path.length === repeat.keyPath.length &&
		path.every((segment, at) => segment === repeat.keyPath[at])
	)
		return [];
	return rowsDecidedBy(repeat, graph);
}

type CallerGraph = PassingGraph & Pick<SemanticGraphArtifact, 'componentEdges'>;
type ChangingProps = CompileTsrxModuleInput['changingProps'];

/** Whether something can change a list's rows after load. A caller in another file counts where the build found one, or where no build looked. */
export function rowsCanChange(repeat: Repeat, owner: string, graph: CallerGraph, changing: ChangingProps): boolean {
	const props = rowsDecidedBy(repeat, graph);
	return !props || propsCanChange(owner, props, graph, changing, new Set());
}

function propsCanChange(
	componentName: string,
	props: ReadonlyArray<string>,
	graph: CallerGraph,
	changing: ChangingProps,
	seen: Set<string>,
): boolean {
	const unseen = props.filter((prop) => !seen.has(`${componentName} ${prop}`));
	if (unseen.length === 0) return false;
	for (const prop of unseen) seen.add(`${componentName} ${prop}`);
	const component = graph.components.find(({ name }) => name === componentName);
	const callers = graph.componentEdges.filter((edge) => !edge.importSource && edge.childComponentName === componentName);
	const elsewhere = !component || !!component.exportName || !!component.otherExportNames?.length || callers.length === 0;
	if (elsewhere && (changing === undefined || changing === true)) return true;
	if (changing && changing !== true && unseen.some((prop) => changing[componentName]?.includes(prop))) return true;
	return callers.some((edge) =>
		unseen.some((name) => {
			const prop =
				edge.props.find((candidate) => candidate.kind !== 'spread' && candidate.name === name) ??
				edge.props.find((candidate) => candidate.kind === 'spread');
			if (!prop) return false;
			const passed = passedProp(prop, graph, edge.parentComponentName, edge.keyedRepeatScopeIds);
			if (passed.kind === 'fixed') return false;
			return (
				passed.kind !== 'forwarded' ||
				!!passed.pageQuery ||
				propsCanChange(edge.parentComponentName, passed.props.length > 0 ? passed.props : [name], graph, changing, seen)
			);
		}),
	);
}
