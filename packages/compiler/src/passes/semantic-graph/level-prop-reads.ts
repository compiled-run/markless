import { isIdentifierName } from '@markless/yuku/yuku/utils';
import type {
	SemanticComponentEdge,
	SemanticComponentPropBinding,
	SemanticGraphBinding,
	SemanticStateRead,
	SourceSpan,
} from '../../artifacts.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
} from '../../artifact-helpers/graph-paths.ts';
import { composesItself } from '../../component-edge-instance.ts';
import type { CallbackProps } from './level-callbacks.ts';
import type { WalkState } from './types.ts';

const PROPS = 'prop:props';

type Graph = WalkState['graph'];
type HandlerSpan = Pick<SourceSpan, 'start' | 'end'> & {
	readonly owner: string;
	/** A level runs it, or finds it by id. */
	readonly byLevel: boolean;
};
type PropRead = {
	readonly owner: string;
	readonly prop: string;
	readonly path: ReadonlyArray<string>;
};

/**
 * A level of a component that renders itself keeps the props it was drawn with, and no edge says which
 * state its own came from. Its computeds follow it, so what handlers read of a prop that can change
 * is read through one. It holds them in one object: a served payload shares what an object holds, never the object itself.
 */
export function followPropsInLevelHandlers({ graph }: WalkState, callbacks: CallbackProps): void {
	const { componentEdges } = graph;
	const levels = new Set(
		graph.components
			.map(({ name }) => name)
			.filter((name) => composesItself(name, componentEdges)),
	);
	const spans = handlerSpans(graph, levels);
	if (!spans.some((span) => span.byLevel)) return;
	const reads = graph.stateReads.map((read) => {
		const inHandler = spans.filter(
			(span) => span.owner === read.componentName && contains(span, read.sourceSpan),
		);
		const prop = inHandler.length > 0 ? propRead(read, graph) : undefined;
		return { read, prop, byLevel: inHandler.some((span) => span.byLevel) };
	});

	const inHandlers = reads.flatMap(({ prop }) => (prop ? [prop] : []));
	const wanted = [
		...reads.flatMap(({ prop, byLevel }) => (prop && byLevel ? [prop] : [])),
		...propsHandedToHandlers(graph, levels, inHandlers),
	].filter(
		({ owner, prop }) =>
			!callbacks.called.get(owner)?.has(prop) && canChange(owner, prop, graph),
	);
	const followed = new Map(
		[...new Set(wanted.map(({ owner }) => owner))].map((owner) => [
			owner,
			mintPropsComputed(
				owner,
				new Set(wanted.flatMap((read) => (read.owner === owner ? [read.prop] : []))),
				graph,
			),
		]),
	);
	graph.stateReads = reads.map(({ read, prop, byLevel }) => {
		const computed = prop && byLevel ? followed.get(prop.owner) : undefined;
		return prop && computed?.followsProps?.includes(prop.prop)
			? {
					...read,
					followed: {
						followedProp: prop.prop,
						graphNodeId: computed.id,
						path: [prop.prop, ...prop.path],
					},
				}
			: read;
	});
}

function handlerSpans(graph: Graph, levels: ReadonlySet<string>): ReadonlyArray<HandlerSpan> {
	const spans = (
		owner: string,
		byLevel: boolean,
		written: ReadonlyArray<SourceSpan | undefined>,
	) =>
		written.flatMap((span) =>
			span ? [{ start: span.start, end: span.end, owner, byLevel }] : [],
		);
	return [
		...graph.events.flatMap(({ componentName, handlerSpan, handlerDefinitionSpans }) =>
			componentName
				? spans(componentName, levels.has(componentName), [
						handlerSpan,
						...(handlerDefinitionSpans ?? []),
					])
				: [],
		),
		...graph.componentEdges.flatMap(({ parentComponentName, props }) =>
			props.flatMap((prop) =>
				prop.kind === 'callback'
					? spans(
							parentComponentName,
							prop.levelCallback === true || levels.has(parentComponentName),
							[prop.sourceSpan, ...(prop.definitionSpans ?? [])],
						)
					: [],
			),
		),
	];
}

function contains(outer: HandlerSpan, inner: SourceSpan | undefined): boolean {
	return inner !== undefined && outer.start <= inner.start && inner.end <= outer.end;
}

function propRead(read: SemanticStateRead, graph: Graph): PropRead | undefined {
	const owner = read.componentName;
	if (!owner || read.sharedDefinitionId) return undefined;
	const resolved = resolveGraphPath(
		read.source,
		graphBindingMap(graph, undefined, owner),
		semanticAliasMap(graph, undefined, owner),
	);
	const [prop, ...path] = resolved?.binding.id === PROPS ? resolved.path : [];
	return prop === undefined ? undefined : { owner, prop, path };
}

/** The props of levels that an ordinary component placed in one, or a component it places in turn, reads in a handler. */
function propsHandedToHandlers(
	graph: Graph,
	levels: ReadonlySet<string>,
	read: ReadonlyArray<PropRead>,
): ReadonlyArray<Omit<PropRead, 'path'>> {
	const inHandlers = new Set(read.map(({ owner, prop }) => `${owner}.${prop}`));
	const handed = graph.componentEdges.flatMap((edge) =>
		edge.props.flatMap((prop) => {
			const from =
				prop.kind === 'graph-reference' && prop.graphNodeId === PROPS
					? prop.path[0]
					: undefined;
			return from === undefined
				? []
				: [{ edge, name: prop.name, from, key: `${edge.parentComponentName}.${from}` }];
		}),
	);
	// Another file's component may read any of them.
	const reaches = ({ edge, name }: (typeof handed)[number]) =>
		edge.importSource !== undefined || inHandlers.has(`${edge.childComponentName}.${name}`);
	for (let size = -1; size !== inHandlers.size;) {
		size = inHandlers.size;
		for (const hand of handed) if (reaches(hand)) inHandlers.add(hand.key);
	}
	return handed.flatMap((hand) =>
		levels.has(hand.edge.parentComponentName) &&
		!levels.has(hand.edge.childComponentName) &&
		reaches(hand)
			? [{ owner: hand.edge.parentComponentName, prop: hand.from }]
			: [],
	);
}

/** Whether anything that renders the component can hand this prop another value than the one it was drawn with. */
function canChange(
	component: string,
	name: string,
	graph: Graph,
	seen = new Set<string>(),
): boolean {
	const key = `${component}.${name}`;
	if (seen.has(key)) return false;
	seen.add(key);
	// Another file renders it with values this one cannot see.
	if (graph.components.some((candidate) => candidate.name === component && candidate.exportName))
		return true;
	return graph.componentEdges.some((edge) => {
		if (edge.importSource || edge.childComponentName !== component) return false;
		const nodeCanChange = (
			graphNodeId: string | undefined,
			path: ReadonlyArray<string> = [],
		): boolean => {
			if (graphNodeId === PROPS && path[0] !== undefined)
				return canChange(edge.parentComponentName, path[0], graph, seen);
			const node = graph.graphBindings.find((binding) => binding.id === graphNodeId);
			if (node?.kind !== 'computed' || node.async) return true;
			return (node.dependencies ?? []).some((read) =>
				nodeCanChange(read.graphNodeId, read.path),
			);
		};
		const prop = handedProp(edge, name);
		if (prop?.kind === 'spread') return true;
		if (prop?.kind === 'graph-reference') return nodeCanChange(prop.graphNodeId, prop.path);
		if (prop?.kind !== 'opaque' || prop.fixedValue || prop.buildTimeValue) return false;
		const list = graph.keyedRepeats.find((repeat) => repeat.id === prop.rowRead?.repeatId);
		return !list || nodeCanChange(list.collectionGraphNodeId, list.collectionPath);
	});
}

function handedProp(
	edge: SemanticComponentEdge,
	name: string,
): SemanticComponentPropBinding | undefined {
	return edge.props.findLast(
		(prop) =>
			prop.name === name || (prop.kind === 'spread' && !prop.excludeNames.includes(name)),
	);
}

function mintPropsComputed(
	owner: string,
	props: ReadonlySet<string>,
	graph: Graph,
): SemanticGraphBinding | undefined {
	const reads = [...props].flatMap((name) => {
		const declared = graph.componentPropBindings.find(
			({ componentName, propPath, defaultSource }) =>
				componentName === owner &&
				defaultSource === undefined &&
				(propPath.length === 0 || (propPath.length === 1 && propPath[0] === name)),
		);
		if (!declared) return [];
		const { componentId, localName, propPath } = declared;
		const members = propPath.length === 0 ? [name] : [];
		const member = isIdentifierName(name) ? `.${name}` : `[${JSON.stringify(name)}]`;
		return [
			{
				componentId,
				name,
				source: localName + (members.length > 0 ? member : ''),
				local: { name: localName, members },
			},
		];
	});
	if (!reads[0]) return undefined;
	const binding: SemanticGraphBinding = {
		id: `computed:levelProps:${owner}`,
		name: unusedName(graph),
		kind: 'computed',
		componentId: reads[0].componentId,
		componentName: owner,
		writable: false,
		async: false,
		asyncCapable: false,
		followsProps: reads.map(({ name }) => name),
		functionSource: `() => ({ ${reads.map(({ name, source }) => `${JSON.stringify(name)}: ${source}`).join(', ')} })`,
		dependencies: reads.map(({ name, source, local }) => ({
			source,
			graphNodeId: PROPS,
			path: [name],
			local,
		})),
	};
	graph.graphBindings.push(binding);
	return binding;
}

function unusedName(graph: Graph): string {
	const taken = new Set(graph.graphBindings.map((binding) => binding.name));
	let at = 0;
	while (taken.has(`marklessLevelProps${at}`)) at++;
	return `marklessLevelProps${at}`;
}
