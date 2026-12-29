import { FIELD_PROPERTIES } from '@markless/web/fns/field-properties';
import type {
	SemanticGraphArtifact,
	SemanticGraphBinding,
	SemanticGraphDiagnostic,
	SemanticTemplateRead,
	SourceSpan,
	SemanticComponentEdge,
	PropCopy,
} from '../../artifacts.ts';
import {
	graphBindingMap,
	templateReadPath,
	resolveGraphPath,
	semanticAliasMap,
	splitStaticGraphPath,
	valueAtPath,
} from '../../artifact-helpers/graph-paths.ts';
import { asyncKeyInputs, asyncReach } from '../paired-async-values.ts';
import { TEMPLATE_EXPRESSION_GRAPH_NODE_PREFIX } from '../public-render/boundary-runner.ts';
import { asyncInputBesideValueDiagnostic, managedAriaBusyDiagnostic } from './diagnostics.ts';
import { FIELD_TAGS, FOCUSED_FIELD_EVENTS, callbackFunction, itemFieldsWritten, memberRead, reachedFunctionSpans, writesArgument, writesArgumentInItem, writesEachRun, writesFieldAsTyped, writesInRun, writesNumber, writesWhatIsCompared } from './event-field-reads.ts';
import { resolveSharedInstanceGraphPath, type SharedInstanceGraph } from './collect-shared.ts';
import { spreadHostsField } from './spread-hosts.ts';
import type { ModuleSemantics } from './shared-ast.ts';
import { answersText, expressionAt } from './text-answers.ts';
import type { AuthoredAriaBusy, MutableSemanticGraphArtifact } from './types.ts';

type RefreshGraph = Pick<
	SemanticGraphArtifact,
	| 'graphBindings'
	| 'aliases'
	| 'templateReads'
	| 'keyedRepeats'
	| 'hostNodes'
	| 'asyncBoundaries'
	| 'events'
	| 'stateWrites'
>;

export type AsyncRefreshBoundary = {
	readonly boundaryId: string;
	readonly keywordSpan?: SourceSpan;
	/** The async values the block's content reads, directly or through sync computeds. */
	readonly values: ReadonlyArray<SemanticGraphBinding>;
	/** The state and props those values are fetched with. */
	readonly inputs: ReadonlyArray<SemanticGraphBinding>;
	/** The elements a refresh marks busy, in document order, with the async values each reads. */
	readonly busy: ReadonlyArray<{
		readonly tagName: string;
		readonly values: ReadonlyArray<string>;
	}>;
};

/** What a refresh does in each @try block: the values it waits on, their inputs, and the elements it marks busy. */
export function asyncRefreshFacts(graph: RefreshGraph): ReadonlyArray<AsyncRefreshBoundary> {
	const { readNodes, readAsyncValues, hostsById, bindingsById } = refreshContext(graph);
	const namedInputs = asyncRefreshInputs(graph);
	const order = new Map(graph.hostNodes.map((host, index) => [host.id, index]));
	return graph.asyncBoundaries.map((boundary) => {
		const values = new Set<string>();
		const busyHosts = new Map<string, Set<string>>();
		for (const { hostNodeId, asyncValues } of boundaryReads(
			graph,
			boundary.id,
			readNodes,
			readAsyncValues,
		)) {
			for (const value of asyncValues) {
				values.add(value);
				busyHosts.set(hostNodeId, (busyHosts.get(hostNodeId) ?? new Set()).add(value));
			}
		}
		return {
			boundaryId: boundary.id,
			...(boundary.keywordSpan ? { keywordSpan: boundary.keywordSpan } : {}),
			values: [...values].flatMap((id) => bindingsById.get(id) ?? []),
			inputs: [...new Set([...values].flatMap(namedInputs))],
			busy: [...busyHosts]
				.sort(([left], [right]) => (order.get(left) ?? 0) - (order.get(right) ?? 0))
				.flatMap(([id, read]) => {
					const tagName = hostsById.get(id)?.tagName;
					return tagName ? [{ tagName, values: [...read] }] : [];
				}),
		};
	});
}

/** The state and props an async value is fetched with, through sync computeds and upstream async values. */
export function asyncRefreshInputs(
	graph: Pick<SemanticGraphArtifact, 'graphBindings'>,
): (graphNodeId: string) => ReadonlyArray<SemanticGraphBinding> {
	const bindingsById = new Map(graph.graphBindings.map((binding) => [binding.id, binding]));
	const inputsOf = asyncKeyInputs(
		new Map(
			graph.graphBindings.flatMap((binding) =>
				binding.kind === 'computed' ? [[binding.id, binding] as const] : [],
			),
		),
	);
	return (graphNodeId) =>
		[...inputsOf(graphNodeId)].flatMap((id) => {
			const binding = bindingsById.get(id);
			return binding && (binding.kind === 'state' || binding.kind === 'prop')
				? [binding]
				: [];
		});
}

// Text inside a @try that shows one of its async value's inputs without the value switches before the new data lands.
export function collectAsyncInputBesideValueDiagnostics(
	graph: RefreshGraph &
		Pick<SemanticGraphArtifact, 'filename'> & { diagnostics: SemanticGraphDiagnostic[] },
): void {
	const { readAsyncValues, readNodes, hostsById, bindingsById } = refreshContext(graph);
	const { shownInputs, fetchInputs } = inputEdges(graph, bindingsById);
	for (const boundary of graph.asyncBoundaries) {
		const reads = boundaryReads(graph, boundary.id, readNodes, readAsyncValues);
		const values = [...new Set(reads.flatMap((read) => read.asyncValues))];
		if (values.length === 0) continue;
		for (const { read, hostNodeId, asyncValues } of reads) {
			if (!read || read.target.kind !== 'text' || asyncValues.length > 0) continue;
			if (CONTROL_TAGS.has(hostsById.get(hostNodeId)?.tagName ?? '')) continue;
			const shown = shownInputs(read);
			const value = values.find((id) => [...fetchInputs(id).keys()].some((key) => shown.has(key)));
			if (!value) continue;
			const input = [...fetchInputs(value).values()].find((edge) => shown.has(edge.key))!;
			if (hostWrites(graph, hostNodeId).has(input.graphNodeId)) continue;
			graph.diagnostics.push(
				asyncInputBesideValueDiagnostic({
					read: read.authoredSource ?? read.source,
					input: input.name,
					value: bindingsById.get(value)?.name ?? value,
					span: read.sourceSpan,
				}),
			);
		}
	}
}

type InputEdge = { readonly key: string; readonly graphNodeId: string; readonly name: string };

// Inputs keyed per prop, not per props object: `{a}` beside a value fetched with `b` reads no input of it.
function inputEdges(
	graph: RefreshGraph,
	bindingsById: ReadonlyMap<string, SemanticGraphBinding>,
) {
	const edgeOf = (graphNodeId: string, path: ReadonlyArray<string>): InputEdge | null => {
		const binding = bindingsById.get(graphNodeId);
		if (binding?.kind !== 'state' && binding?.kind !== 'prop') return null;
		const prop = graphNodeId === 'prop:props' ? path[0] : undefined;
		if (graphNodeId === 'prop:props' && prop === undefined) return null;
		return prop === undefined
			? { key: graphNodeId, graphNodeId, name: binding.name }
			: { key: `${graphNodeId}.${prop}`, graphNodeId, name: prop };
	};
	const collect = (
		graphNodeId: string,
		into: Map<string, InputEdge>,
		seen: Set<string>,
		throughAsync: boolean,
	): void => {
		if (seen.has(graphNodeId)) return;
		seen.add(graphNodeId);
		const binding = bindingsById.get(graphNodeId);
		if (binding?.kind !== 'computed') return;
		for (const dependency of binding.dependencies ?? []) {
			if (dependency.armGuard) continue;
			const edge = edgeOf(dependency.graphNodeId, dependency.path);
			if (edge) into.set(edge.key, edge);
			const upstream = bindingsById.get(dependency.graphNodeId);
			if (upstream?.kind === 'computed' && (throughAsync || upstream.async !== true))
				collect(dependency.graphNodeId, into, seen, throughAsync);
		}
	};
	const fetched = new Map<string, ReadonlyMap<string, InputEdge>>();
	const fetchInputs = (graphNodeId: string): ReadonlyMap<string, InputEdge> => {
		let inputs = fetched.get(graphNodeId);
		if (!inputs) {
			const into = new Map<string, InputEdge>();
			collect(graphNodeId, into, new Set(), true);
			fetched.set(graphNodeId, (inputs = into));
		}
		return inputs;
	};
	const shownInputs = (read: SemanticTemplateRead): ReadonlySet<string> => {
		const into = new Map<string, InputEdge>();
		if (read.computedGraphNodeId) collect(read.computedGraphNodeId, into, new Set(), false);
		else {
			const resolved = resolveGraphPath(
				templateReadPath(read),
				graphBindingMap(graph, null, read.componentName),
				semanticAliasMap(graph as SemanticGraphArtifact, null, read.componentName),
			);
			const edge = resolved ? edgeOf(resolved.binding.id, resolved.path) : null;
			if (edge) into.set(edge.key, edge);
			else if (resolved) collect(resolved.binding.id, into, new Set(), false);
		}
		return new Set(into.keys());
	};
	return { shownInputs, fetchInputs };
}

/**
 * Text that joins state with an async value, inside a control (the nearest enclosing
 * control element), reads the state that control's own handlers write as written.
 * The rest of the text stays matched to what the async value was fetched with.
 */
export function markControlWrittenInputs(
	graph: Omit<RefreshGraph, 'graphBindings'> &
		Pick<MutableSemanticGraphArtifact, 'graphBindings'>,
	hostParents: ReadonlyMap<string, string>,
): void {
	const { reach, hostsById } = refreshContext(graph);
	const control = (hostNodeId: string) => {
		let host: string | undefined = hostNodeId;
		while (host && !CONTROL_TAGS.has(hostsById.get(host)?.tagName ?? ''))
			host = hostParents.get(host);
		return host;
	};
	const marked = new Map<string, ReadonlySet<string>>();
	for (const read of graph.templateReads) {
		const id = read.computedGraphNodeId;
		if (read.target.kind !== 'text' || !id?.startsWith(TEMPLATE_EXPRESSION_GRAPH_NODE_PREFIX))
			continue;
		const host = control(read.hostNodeId);
		if (!host || reach([id]).asyncValues.size === 0) continue;
		const written = hostWrites(graph, host);
		if (written.size > 0) marked.set(id, written);
	}
	if (marked.size === 0) return;
	graph.graphBindings = graph.graphBindings.map((binding) => {
		const written = marked.get(binding.id);
		if (
			!written ||
			!binding.dependencies?.some((dependency) => written.has(dependency.graphNodeId))
		)
			return binding;
		return {
			...binding,
			dependencies: binding.dependencies.map((dependency) =>
				written.has(dependency.graphNodeId)
					? { ...dependency, writtenByControl: true as const }
					: dependency,
			),
		};
	});
}

// The runtime owns aria-busy on every element a refresh marks, so an authored one there is overwritten.
export function collectManagedAriaBusyDiagnostics(
	graph: RefreshGraph & { diagnostics: SemanticGraphDiagnostic[] },
	authored: ReadonlyArray<AuthoredAriaBusy>,
): void {
	if (authored.length === 0) return;
	const { readNodes, readAsyncValues } = refreshContext(graph);
	const marked = new Set(
		graph.asyncBoundaries.flatMap((boundary) =>
			boundaryReads(graph, boundary.id, readNodes, readAsyncValues).flatMap((read) =>
				read.asyncValues.length > 0 ? [read.hostNodeId] : [],
			),
		),
	);
	for (const { hostNodeId, sourceSpan } of authored)
		if (marked.has(hostNodeId)) graph.diagnostics.push(managedAriaBusyDiagnostic(sourceSpan));
}

// Text in these elements names the control's own choice, which the user just made.
const CONTROL_TAGS = new Set(['button', 'select', 'option', 'textarea', 'label']);

function refreshContext(graph: RefreshGraph) {
	const bindingsById = new Map(graph.graphBindings.map((binding) => [binding.id, binding]));
	const computed = new Map(
		graph.graphBindings.flatMap((binding) =>
			binding.kind === 'computed' ? [[binding.id, binding] as const] : [],
		),
	);
	const { reach } = asyncReach(computed);
	const inputsOf = asyncKeyInputs(computed);
	const hostsById = new Map(graph.hostNodes.map((host) => [host.id, host]));
	const readNodes = (read: SemanticTemplateRead): ReadonlyArray<string> => {
		if (read.computedGraphNodeId) return [read.computedGraphNodeId];
		const gates = (read.asyncGateReads ?? []).map((gate) => gate.graphNodeId);
		const resolved = resolveGraphPath(
			templateReadPath(read),
			graphBindingMap(graph, null, read.componentName),
			semanticAliasMap(graph as SemanticGraphArtifact, null, read.componentName),
		);
		return resolved ? [...gates, resolved.binding.id] : gates;
	};
	const readAsyncValues = (nodes: ReadonlyArray<string>) => [...reach(nodes).asyncValues];
	return { bindingsById, reach, inputsOf, hostsById, readNodes, readAsyncValues };
}

type BoundaryRead = {
	readonly read?: SemanticTemplateRead;
	readonly hostNodeId: string;
	readonly asyncValues: ReadonlyArray<string>;
};

// The @try arm's own reads: element bindings and keyed lists, never the @pending or @catch arm or a nested block.
function boundaryReads(
	graph: RefreshGraph,
	boundaryId: string,
	readNodes: (read: SemanticTemplateRead) => ReadonlyArray<string>,
	readAsyncValues: (nodes: ReadonlyArray<string>) => ReadonlyArray<string>,
): ReadonlyArray<BoundaryRead> {
	const inTryArm = (hostNodeId: string) => {
		const host = graph.hostNodes.find((candidate) => candidate.id === hostNodeId);
		return host?.asyncBoundaryId === boundaryId && host.asyncBoundaryArm === 0;
	};
	const reads: BoundaryRead[] = [];
	for (const read of graph.templateReads)
		if (read.asyncBoundaryId === boundaryId && inTryArm(read.hostNodeId))
			reads.push({
				read,
				hostNodeId: read.hostNodeId,
				asyncValues: readAsyncValues(readNodes(read)),
			});
	for (const repeat of graph.keyedRepeats) {
		if (repeat.asyncBoundaryId !== boundaryId || !inTryArm(repeat.parentHostNodeId)) continue;
		const componentName = graph.asyncBoundaries.find(
			(boundary) => boundary.id === boundaryId,
		)?.componentName;
		const collection =
			repeat.collectionGraphNodeId ??
			resolveGraphPath(
				repeat.collectionSource,
				graphBindingMap(graph, null, componentName),
				semanticAliasMap(graph as SemanticGraphArtifact, null, componentName),
			)?.binding.id;
		if (collection)
			reads.push({
				hostNodeId: repeat.parentHostNodeId,
				asyncValues: readAsyncValues([collection]),
			});
	}
	return reads;
}

// The graph nodes the element's own event handlers write.
function hostWrites(graph: RefreshGraph, hostNodeId: string): ReadonlySet<string> {
	return new Set(
		graph.events.flatMap((event) =>
			event.hostNodeId === hostNodeId && event.handlerSpan ? writesWithin(graph, [event.handlerSpan]) : [],
		),
	);
}

function writesWithin(
	graph: RefreshGraph,
	spans: ReadonlyArray<{ readonly start: number; readonly end: number }>,
): ReadonlyArray<string> {
	return graph.stateWrites.flatMap((write) => {
		const at = write.targetSpan?.start;
		if (at === undefined || !spans.some((span) => at >= span.start && at <= span.end)) return [];
		const node = writtenNode(graph, write);
		return node ? [node] : [];
	});
}

function writtenNode(graph: RefreshGraph, write: RefreshGraph['stateWrites'][number]): string | undefined {
	const [root] = splitStaticGraphPath(write.target);
	return root ? graphBindingMap(graph, null, write.componentName).get(root)?.id : undefined;
}

/** A handler that writes the state a field shows changes that field, as one that assigns to it does. */
export function markBoundFieldWrites(
	graph: Omit<RefreshGraph, 'events'> & Pick<MutableSemanticGraphArtifact, 'events'>,
	hostParents: ReadonlyMap<string, string>,
	semantic: () => ModuleSemantics,
): void {
	const shown =graph.templateReads.filter(
		(read) => read.target.kind === 'property' && (read.target.name === 'value' || read.target.name === 'checked'),
	);
	if (shown.length === 0) return;
	const { readNodes, inputsOf, hostsById } = refreshContext(graph);
	const fields = shown.flatMap((read) => {
		if (!FIELD_TAGS.has(hostsById.get(read.hostNodeId)?.tagName ?? '')) return [];
		const around = new Set<string>();
		for (let host: string | undefined = read.hostNodeId; host; host = hostParents.get(host)) around.add(host);
		const nodes = readNodes(read).flatMap((node) => [node, ...inputsOf(node)]);
		return [{ property: (read.target as { readonly name: 'value' | 'checked' }).name, around, nodes: new Set(nodes) }];
	});
	graph.events = graph.events.map((event) => {
		if (!FOCUSED_FIELD_EVENTS.has(event.eventName)) return event;
		const near = fields.filter((field) => field.around.has(event.hostNodeId));
		if (near.length === 0 || !event.handlerSpan) return event;
		const writes = writesWithin(graph, reachedFunctionSpans(semantic(), event.handlerSpan));
		const written = near.flatMap((field) => (writes.some((node) => field.nodes.has(node)) ? [field.property] : []));
		return written.length === 0
			? event
			: { ...event, fieldReads: [...new Set([...(event.fieldReads ?? []), ...written])].sort() };
	});
}

// What an expression over a keyed row names, which is not one graph path; a name from elsewhere leaves it out of sight.
function rowReadNodes(
	graph: RefreshGraph,
	semantic: () => ModuleSemantics,
	readNodes: (read: SemanticTemplateRead) => ReadonlyArray<string>,
): (read: SemanticTemplateRead) => ReadonlyArray<string> | undefined {
	return (read: SemanticTemplateRead): ReadonlyArray<string> | undefined => {
		const span = read.sourceSpan;
		if (read.computedGraphNodeId || !span || readNodes(read).length > 0) return undefined;
		const bindings = graphBindingMap(graph, null, read.componentName);
		const nodes: string[] = [];
		for (const { node, binding } of semantic().references) {
			if (node.start < span.start || node.end > span.end || !binding) continue;
			const { name } = binding;
			const { start } = binding.declarations[0]!;
			if (start >= span.start && start < span.end) continue;
			const listed = graph.keyedRepeats.filter((repeat) => repeat.itemName === name);
			const named = bindings.get(name)?.id;
			const found = named ? [named] : listed.flatMap((repeat) => {
				const list = repeat.collectionGraphNodeId ?? bindings.get(splitStaticGraphPath(repeat.collectionSource)[0] ?? '')?.id;
				return list ? [list] : [];
			});
			if (found.length !== Math.max(1, listed.length)) return [];
			nodes.push(...found);
		}
		return nodes;
	};
}

/**
 * A handler notes what it writes unless each write to a state its field shows is made in its first run, every time: then
 * what the field paints answers the handler that ran last. What a prop, a shared value or a spread brings is out of sight.
 */
export function markNotedFieldWrites(
	graph: Omit<RefreshGraph, 'events'> & Pick<MutableSemanticGraphArtifact, 'events' | 'markup'>,
	hostParents: ReadonlyMap<string, string>,
	semantic: () => ModuleSemantics,
): void {
	if (!graph.events.some((event) => event.fieldReads)) return;
	const { hostsById, bindingsById, readNodes, inputsOf } = refreshContext(graph);
	const spreads = new Set(spreadHostsField(graph.markup.chunks).spreadHosts?.map((host) => host.hostNodeId));
	const inSight = (node: string) => {
		const binding = bindingsById.get(node);
		return (
			(binding?.kind === 'state' || (binding?.kind === 'computed' && !binding.async)) &&
			!binding.sharedDefinitionId &&
			!binding.storage
		);
	};
	const rowNodes = rowReadNodes(graph, semantic, readNodes);
	const runsAtOnce = (event: RefreshGraph['events'][number]): boolean => {
		if (!FIELD_TAGS.has(hostsById.get(event.hostNodeId)?.tagName ?? '') || spreads.has(event.hostNodeId)) return false;
		const shown = graph.templateReads.flatMap((read) =>
			read.hostNodeId === event.hostNodeId &&
			read.target.kind === 'property' &&
			(FIELD_PROPERTIES as ReadonlyArray<string>).includes(read.target.name)
				? [rowNodes(read) ?? readNodes(read)]
				: [],
		);
		if (shown.length === 0) return true;
		const nodes = new Set(shown.flatMap((read) => read.flatMap((node) => [node, ...inputsOf(node)])));
		if (shown.some((read) => read.length === 0) || ![...nodes].every(inSight)) return false;
		// An edit's dispatch lasts as long as each handler it reaches.
		for (let host: string | undefined = event.hostNodeId; host; host = hostParents.get(host))
			for (const heard of graph.events) {
				if (heard.hostNodeId !== host || !FOCUSED_FIELD_EVENTS.has(heard.eventName)) continue;
				if (!heard.handlerSpan || heard.handlerIsAsync) return false;
				const spans = reachedFunctionSpans(semantic(), heard.handlerSpan);
				if (spans.some((span) => span.async)) return false;
				for (const write of graph.stateWrites) {
					const at = write.targetSpan?.start;
					if (at === undefined || !spans.some((span) => at >= span.start && at <= span.end)) continue;
					const node = writtenNode(graph, write);
					// A write without a node is one to a row's item.
					if ((!node || nodes.has(node)) && !writesEachRun(semantic(), heard.handlerSpan, at)) return false;
				}
			}
		return true;
	};
	graph.events = graph.events.map((event) =>
		event.fieldReads && !runsAtOnce(event) ? { ...event, notesFieldWrites: true as const } : event,
	);
}

const FOLLOWED_EVENTS: ReadonlySet<string> = new Set(['input', 'change']);

/**
 * A handler that writes the state its own field shows, where what is shown may differ from what was typed: a value worked
 * out from it, or one the handler changes first. The write may leave the state as it was, and then nothing paints the field.
 * A write beside what the field shows is a draft of its own, and one after an `await` may answer older text: both leave it.
 */
export function markFieldFollows(
	graph: Omit<RefreshGraph, 'events'> & Pick<MutableSemanticGraphArtifact, 'events' | 'componentEdges'>,
	semantic: () => ModuleSemantics,
	copiesOf: (edge: SemanticComponentEdge) => ReadonlyArray<PropCopy>,
): void {
	const called = graph.componentEdges.some(({ props }) => props.some(({ kind }) => kind === 'callback'));
	if (!called && !graph.events.some(({ eventName }) => FOLLOWED_EVENTS.has(eventName))) return;
	const { hostsById, bindingsById, readNodes } = refreshContext(graph);
	const rowNodes = rowReadNodes(graph, semantic, readNodes);
	const statesBehind = (node: string, path: ReadonlyArray<string>, seen: ReadonlySet<string> = new Set()): ReadonlyArray<ShownPart> => {
		const binding = bindingsById.get(node);
		if (binding?.kind !== 'computed') return [{ node, path }];
		return seen.has(node)
			? []
			: (binding.dependencies ?? []).flatMap((read) => statesBehind(read.graphNodeId, read.path, new Set([...seen, node])));
	};
	const shownBy = (read: SemanticTemplateRead): ReadonlyArray<ShownPart> => {
		const [root, ...path] = splitStaticGraphPath(read.source);
		const row = rowNodes(read);
		if (row) return root ? row.map((node) => ({ node, path })) : [];
		return readNodes(read).flatMap((node) => statesBehind(node, read.computedGraphNodeId ? [] : path));
	};
	const writesWithin = (handler: SourceSpan) => {
		const spans = reachedFunctionSpans(semantic(), handler);
		return graph.stateWrites.flatMap((write) => {
			const at = write.targetSpan?.start;
			if (at === undefined || !spans.some((span) => at >= span.start && at <= span.end)) return [];
			const node = write.rowRepeatId
				? graph.keyedRepeats.find((repeat) => repeat.id === write.rowRepeatId)?.collectionGraphNodeId
				: writtenNode(graph, write);
			return node ? [{ node, path: splitStaticGraphPath(write.target).slice(1), write, at }] : [];
		});
	};
	const handedTo = ({ props }: SemanticComponentEdge): ReadonlyArray<ShownPart> =>
		props.flatMap((prop) => (prop.kind === 'graph-reference' ? statesBehind(prop.graphNodeId, prop.path) : []));
	// A prop that reads a row's item changes with a write to the list, or to what it reads of that item.
	const handedInRow = ({ props }: SemanticComponentEdge) =>
		props.flatMap((prop) => {
			if (prop.kind !== 'opaque' || !(prop.rowRead || prop.readsRow) || !prop.sourceSpan) return [];
			const { sourceSpan, rowRead } = prop;
			return graph.keyedRepeats.flatMap((repeat) => {
				const list = repeat.collectionGraphNodeId;
				const read = rowRead
					? rowRead.repeatId === repeat.id && !rowRead.index ? [rowRead.path] : []
					: semantic().references.flatMap(({ node, binding }) => {
							if (node.start < sourceSpan.start || node.end > sourceSpan.end || binding?.name !== repeat.itemName) return [];
							const member = memberRead(semantic(), node);
							return [member === undefined ? [] : [member]];
						});
				return list && read.length > 0 ? [{ prop: prop.name, repeat, list: statesBehind(list, repeat.collectionPath), item: read.map((path) => ({ node: list, path })), asItIs: !!rowRead }] : [];
			});
		});
	const isWrittenInRow = ({ repeat, list, item }: ReturnType<typeof handedInRow>[number], { node, path, at, write }: ReturnType<typeof writesWithin>[number]) => {
		if (write.rowRepeatId) return write.rowRepeatId === repeat.id && isShown(item, node, path);
		if (!isShown(list, node, path)) return false;
		const fields = itemFieldsWritten(semantic(), at);
		return !fields || item.some(({ path: [name] }) => name === undefined || fields.includes(name));
	};
	graph.componentEdges = graph.componentEdges.map((edge) => {
		const inRow = called ? handedInRow(edge) : [];
		const handed = handedTo(edge);
		if (handed.length === 0 && inRow.length === 0) return edge;
		const computeds = edge.props.flatMap((prop) => (prop.kind === 'graph-reference' && bindingsById.get(prop.graphNodeId)?.kind === 'computed' ? [[prop.graphNodeId, ...prop.path]] : []));
		return {
			...edge,
			props: edge.props.map((prop) => {
				if (prop.kind !== 'callback' || !prop.sourceSpan || prop.returnsPromise) return prop;
				const callback = callbackFunction(semantic(), expressionAt(semantic(), prop.sourceSpan));
				const inRun = writesWithin(prop.sourceSpan).filter(({ at }) => !callback || writesInRun(semantic(), at, callback));
				const rows = inRow.filter((row) => inRun.some((write) => isWrittenInRow(row, write)));
				const written = inRun.filter((write) => isShown(handed, write.node, write.path) || rows.some((row) => isWrittenInRow(row, write)));
				const lists = [...new Set(rows.map(({ repeat }) => repeat))].flatMap((repeat) => (bindingsById.get(repeat.collectionGraphNodeId!)?.kind === 'computed' ? [[repeat.collectionGraphNodeId!, ...repeat.collectionPath]] : []));
				const shown = [...computeds, ...lists].filter(([computed = '']) => written.some(({ node, path }) => isShown(statesBehind(computed, []), node, path)));
				const asItIs = ({ at }: { readonly at: number }) => writesArgument(semantic(), at, callback) || (rows.length > 0 && writesArgumentInItem(semantic(), at, callback));
				if (shown.length === 0 && rows.every((row) => row.asItIs) && written.every(asItIs)) return prop;
				const props = [...new Set(rows.map(({ prop }) => prop))];
				return {
					...prop,
					handsBack: {
						states: [...new Set(written.map(({ node }) => node))],
						computeds: shown,
						...(rows[0] && {
							row: {
								itemName: rows[0].repeat.itemName,
								props,
								copies: copiesOf(edge).flatMap(({ prop: from, ...copy }) => (from === undefined || props.includes(from) ? [copy] : [])),
							},
						}),
					},
				};
			}),
		};
	});
	graph.events = graph.events.map((event) => {
		if (event.handlerIsAsync || event.handlerReturnsPromise) return event;
		if (!event.handlerSpan || !FOLLOWED_EVENTS.has(event.eventName)) return event;
		const host = hostsById.get(event.hostNodeId);
		if (!FIELD_TAGS.has(host?.tagName ?? '')) return event;
		const writes = writesWithin(event.handlerSpan);
		for (const read of graph.templateReads) {
			if (read.hostNodeId !== event.hostNodeId || read.target.kind !== 'property') continue;
			const property = read.target.name;
			if (property !== 'value' && property !== 'checked') continue;
			const parts = shownBy(read);
			const shown = writes.filter(({ node, path }) => isShown(parts, node, path));
			const { sourceSpan } = read;
			if (
				shown.every(
					({ write, at }) =>
						(write.target === read.source && writesFieldAsTyped(semantic(), at)) || (host?.inputType === 'radio' && sourceSpan && writesWhatIsCompared(semantic(), at, sourceSpan)),
				)
			)
				continue;
			return { ...event, fieldFollows: { property, graphNodeIds: [...new Set(shown.map(({ node }) => node))] } };
		}
		return event;
	});
}

const isShown = (parts: ReadonlyArray<ShownPart>, node: string, path: ReadonlyArray<string>): boolean =>
	parts.some((part) => part.node === node && path.every((name, at) => (part.path[at] ?? name) === name));

type ShownPart = { readonly node: string; readonly path: ReadonlyArray<string> };

/** An input shows a number when its type says so, or when what it shows is not known to be text. */
export function markNumberFields(
	graph: Omit<RefreshGraph, 'templateReads'> & Pick<MutableSemanticGraphArtifact, 'templateReads'> & SharedInstanceGraph,
	semantic: () => ModuleSemantics,
): void {
	const isValue = (read: SemanticTemplateRead) => read.target.kind === 'property' && read.target.name === 'value';
	if (!graph.templateReads.some(isValue)) return;
	const hostsById = new Map(graph.hostNodes.map((host) => [host.id, host]));
	const resolve = (source: string, componentName: string | undefined, definitionId?: string) => {
		const [root, ...path] = splitStaticGraphPath(source);
		const binding = root && graphBindingMap(graph, definitionId ?? null, componentName).get(root);
		return binding ? { binding, path } : definitionId ? null : resolveSharedInstanceGraphPath(source, graph, componentName);
	};
	const written = graph.stateWrites.map((write) => ({ write, to: resolve(write.target, write.componentName, write.sharedDefinitionId) }));
	const storesText = ({ valueSpan }: RefreshGraph['stateWrites'][number]) =>
		!!valueSpan && answersText(semantic(), expressionAt(semantic(), valueSpan), () => false);
	// Text to start with and never given a number; or from elsewhere, and only given text.
	const isTextState = (source: string, componentName: string | undefined): boolean => {
		const shown = resolve(source, componentName);
		if (shown?.binding.kind !== 'state') return false;
		const writes = written.flatMap(({ write, to }) =>
			to?.binding === shown.binding && to.path.every((name, at) => (shown.path[at] ?? name) === name) ? [write] : [],
		);
		return typeof valueAtPath(shown.binding.initialValue, shown.path) === 'string'
			? !writes.some(({ targetSpan }) => targetSpan && writesNumber(semantic(), targetSpan.start))
			: writes.length > 0 && writes.every(storesText);
	};
	const showsText = (read: SemanticTemplateRead): boolean =>
		!!read.sourceSpan &&
		answersText(semantic(), expressionAt(semantic(), read.sourceSpan), (path) => isTextState(path.join('.'), read.componentName));
	graph.templateReads = graph.templateReads.map((read) => {
		const host = hostsById.get(read.hostNodeId);
		if (!isValue(read) || host?.tagName !== 'input' || host.inputReadonly) return read;
		const { inputType = 'text' } = host;
		return NUMBER_TYPES.has(inputType) || (NUMBER_TEXT_TYPES.has(inputType) && !showsText(read)) ? { ...read, numberField: true as const } : read;
	});
}

const NUMBER_TYPES: ReadonlySet<string> = new Set(['number', 'unknown']);
// The types a visitor types a number into as text.
const NUMBER_TEXT_TYPES: ReadonlySet<string> = new Set(['text', 'tel', 'search']);
