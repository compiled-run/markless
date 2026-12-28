import type { RuntimeGraph } from '@markless/runtime';
import type { ProtocolStatePayload } from '@markless/serializer';
import {
	PROTOCOL_PROP_GRAPH_NODE_PREFIX as PROP,
	PROTOCOL_PROPS_GRAPH_NODE_ID as PROPS,
} from '../../../serializer/src/protocol/constants.ts';
import { marklessReboundSymbolId } from '../fns/bound-symbol.ts';
import { marklessSsrSpreadProps } from '../fns/ssr.ts';
import { marklessIsThenable, type Awaitable } from '../ssr-data/awaitable.ts';
import type { PrerenderBoundComposer, PrerenderDataSurface, PrerenderRead } from './evaluator.ts';
import { childEdgeSurface } from './owning-surface.ts';

type Edge = NonNullable<PrerenderDataSurface['components'][string]['edges']>[number];

/** The edge that placed an instance, the instance holding that edge, and what placed that one. */
export type OwnerPlacedBy = {
	readonly edge: Edge;
	readonly holder: string;
	readonly path: string;
	/** Where the files declaring the holder and the placed component are rooted. */
	readonly holderRoot: string;
	readonly root: string;
	/** The surface declaring the placed component. */
	readonly surface: PrerenderDataSurface;
	readonly parent?: OwnerPlacedBy;
};

export type OwnerProp =
	| { readonly graphNodeId: string; readonly path: ReadonlyArray<string> }
	| { readonly value: unknown };

/** Follows an instance path from the page down, through each edge it spells, to the edge that placed `componentName` there. */
export function ownerPlacedBy(
	surface: PrerenderDataSurface,
	componentName: string,
	segments: ReadonlyArray<string>,
	segmentsOf: (path: string) => ReadonlyArray<string>,
): OwnerPlacedBy | undefined {
	const from = (
		within: PrerenderDataSurface,
		names: ReadonlyArray<string>,
		at: number,
		holderRoot: string,
		parent?: OwnerPlacedBy,
	): OwnerPlacedBy | undefined => {
		const holder = segments.slice(0, at).join('');
		while (segments[at]?.startsWith('r:')) at++;
		for (const name of names)
			for (const edge of within.components[name]?.edges ?? []) {
				const next = at + segmentsOf(edge.symbolPrefix).length;
				if (next === at || segments.slice(at, next).join('') !== edge.symbolPrefix)
					continue;
				const child = childEdgeSurface(within, edge);
				if (!child) continue;
				const path = segments.slice(0, next).join('');
				const root = child === within ? holderRoot : path;
				const placed = { edge, holder, path, holderRoot, root, surface: child, ...(parent && { parent }) };
				const found =
					next < segments.length
						? from(child, [edge.childComponentName], next, root, placed)
						: edge.childComponentName === componentName
							? placed
							: undefined;
				if (found) return found;
			}
		return undefined;
	};
	const start = segments[0]?.startsWith('m') ? 1 : 0;
	return from(surface, Object.keys(surface.components), start, segments.slice(0, start).join(''));
}

/** Where a prop of the placed instance lives in page space, through every component that only handed it on. */
export function ownerProp(
	placed: OwnerPlacedBy | undefined,
	path: string,
	name: string | undefined,
	rest: ReadonlyArray<string>,
	pageNode: (graphNodeId: string, prefix: string) => string,
): OwnerProp {
	const prop = placed?.edge.props.find((candidate) => candidate.name === name);
	if (placed && prop?.kind === 'graph-reference' && prop.graphNodeId) {
		const { graphNodeId } = prop,
			at = [...(prop.path ?? []), ...rest];
		if (!graphNodeId.startsWith(PROP))
			return { graphNodeId: pageNode(graphNodeId, placed.holder), path: at };
		const [handed, ...below] =
			graphNodeId === PROPS ? at : [graphNodeId.slice(PROP.length), ...at];
		return ownerProp(placed.parent, placed.holder, handed, below, pageNode);
	}
	if (prop && 'value' in prop)
		return {
			value: rest.reduce<unknown>(
				(at, key) => (at as Record<string, unknown> | undefined)?.[key],
				prop.value,
			),
		};
	return { graphNodeId: path + PROPS, path: name === undefined ? rest : [name, ...rest] };
}

/** Every prop the placed instance was handed: its own copy leaves out those that follow a value of a composer's. */
export function ownerProps(
	placed: OwnerPlacedBy | undefined,
	path: string,
	read: PrerenderRead,
	pageNode: (graphNodeId: string, prefix: string) => string,
): object {
	const props = Object.assign({}, read(path + PROPS, []));
	for (const prop of placed?.edge.props ?? []) {
		if (prop.kind === 'spread') {
			if (prop.graphNodeId === PROPS && !prop.path?.length)
				Object.assign(props, marklessSsrSpreadProps(ownerProps(placed!.parent, placed!.holder, read, pageNode), prop.excludeNames));
			continue;
		}
		const from = ownerProp(placed, path, prop.name, [], pageNode),
			value = 'graphNodeId' in from ? read(from.graphNodeId, from.path) : from.value;
		if (value !== undefined) Object.assign(props, { [prop.name]: value });
	}
	return props;
}

/** The composers standing above the placed instance, so a symbol its child bound rebinds through each edge as in a whole render. */
export function ownerComposer(
	placed: OwnerPlacedBy | undefined,
	path: string,
	readAt: (path: string, placed: OwnerPlacedBy | undefined) => PrerenderRead,
	root = placed?.root ?? path,
	instanceReads = new Map<string, PrerenderRead>(),
): PrerenderBoundComposer {
	const read = readAt(path, placed);
	instanceReads.set(path, read);
	return {
		symbolPrefix: path,
		read,
		module: { rootPrefix: root, instanceReads },
		...(placed && {
			bound: {
				boundSymbols: placed.edge.boundSymbols ?? {},
				composer: ownerComposer(
					placed.parent,
					placed.holder,
					readAt,
					placed.holderRoot,
					instanceReads,
				),
			},
		}),
	};
}

/** The id the edges above the placed instance rebind a symbol to, spelled where the file of the last one is rooted. */
export function ownerReboundSymbolId(
	placed: OwnerPlacedBy | undefined,
	symbolId: string,
): string | undefined {
	let bound: string | undefined;
	let at = placed;
	for (let id = symbolId; at; at = at.parent) {
		const next = marklessReboundSymbolId(at.edge.boundSymbols, id);
		if (!next) break;
		id = next;
		bound = at.holderRoot + next;
	}
	return bound;
}

type SyncComputed = ProtocolStatePayload['computed'][number] & { readonly deriveSymbolId: string };

const derivedNodes = new WeakMap<RuntimeGraph, Set<string>>();

/** Renders over `graph`, and again when it read a sync computed the page carries no value for, once that is derived. */
export function withOwnerComputeds<T>(
	graph: RuntimeGraph,
	records: ProtocolStatePayload['computed'],
	derive: (record: SyncComputed) => Promise<void>,
	render: (read: PrerenderRead) => Awaitable<T>,
): Awaitable<T> {
	let derived = derivedNodes.get(graph);
	if (!derived) derivedNodes.set(graph, (derived = new Set()));
	const missing = new Map<string, SyncComputed>();
	const again = async (): Promise<T> => {
		for (const [graphNodeId, record] of missing) {
			derived.add(graphNodeId);
			await derive(record);
		}
		return withOwnerComputeds(graph, records, derive, render);
	};
	const failed = (error: unknown): Promise<T> => {
		if (missing.size > 0) return again();
		throw error;
	};
	try {
		const rendered = render((graphNodeId, path = []) => {
			const value = graph.read(graphNodeId, path);
			if (
				value === undefined &&
				!derived.has(graphNodeId) &&
				graph.read(graphNodeId, []) === undefined
			) {
				const record = records.find((one) => one.graphNodeId === graphNodeId);
				if (record?.async === false && record.deriveSymbolId)
					missing.set(graphNodeId, record as SyncComputed);
			}
			return value;
		});
		return marklessIsThenable(rendered)
			? (rendered as Promise<T>).then((value) => (missing.size > 0 ? again() : value), failed)
			: missing.size > 0
				? again()
				: rendered;
	} catch (error) {
		return failed(error);
	}
}
