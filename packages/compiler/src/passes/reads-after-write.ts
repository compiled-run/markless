import type {
	PlannedSymbol,
	ReadAfterWriteDerive,
	SymbolResolverInput,
} from '../artifacts.ts';
import { isNode, walkNode, type AnyNode } from '../ast/nodes.ts';
import { parseJavaScriptModule } from '../js-ast.ts';
import type { SymbolSourceSemanticsReader } from './capture-semantics.ts';

type WritingSymbol = Extract<PlannedSymbol, { readonly kind: 'event-handler' | 'callback-prop' }>;

/**
 * Spec 03: a computed is derived when it is read, so a read after a write sees the write.
 * Names, per handler and callback, the sync computeds its writes reach and something reads in the same turn.
 */
export function withReadsAfterWrite(
	symbols: ReadonlyArray<PlannedSymbol>,
	input: SymbolResolverInput,
	semantics: SymbolSourceSemanticsReader,
): PlannedSymbol[] {
	const derives = new Map(
		symbols.flatMap((symbol) =>
			symbol.kind === 'sync-computed-derive' && !symbol.rosterPosition && !symbol.rosterCount
				? [[symbol.graphNodeId, symbol] as const]
				: [],
		),
	);
	if (derives.size === 0) return [...symbols];

	// Upstream first, so a node's inputs are named before it.
	const upstream = (graphNodeId: string, seen = new Set<string>()): Set<string> => {
		if (seen.has(graphNodeId)) return seen;
		for (const dependency of derives.get(graphNodeId)?.dependencies ?? [])
			upstream(dependency.graphNodeId, seen);
		return seen.add(graphNodeId);
	};

	return symbols.map((symbol) => {
		if (symbol.kind !== 'event-handler' && symbol.kind !== 'callback-prop') return symbol;
		const written = new Set((symbol.writes ?? []).map((write) => write.graphNodeId));
		const invokesProp = (symbol.reads ?? []).some(
			(read) => isProp(read.graphNodeId) && semantics.read(symbol.source).invokes(read.source),
		);
		if (written.size === 0 && !invokesProp) return symbol;

		const reached = (graphNodeId: string) =>
			[...upstream(graphNodeId)].some(
				(id) => written.has(id) || (invokesProp && isProp(id)),
			);
		const listed = new Set<string>();
		for (const read of [
			...ownReadsAfterWrite(symbol),
			...readsInTheSameTurn(symbol, symbols, input),
		])
			for (const id of upstream(read))
				if (derives.has(id) && reached(id)) listed.add(id);
		if (listed.size === 0) return symbol;

		const readsAfterWrite = [...listed].map((graphNodeId): ReadAfterWriteDerive => {
			const derive = derives.get(graphNodeId)!;
			return {
				graphNodeId,
				deriveSymbolId: derive.id,
				dependencies: (derive.dependencies ?? []).map(({ graphNodeId: id, path }) => ({
					graphNodeId: id,
					path,
				})),
			};
		});
		return { ...symbol, readsAfterWrite };
	});
}

const isProp = (graphNodeId: string) => graphNodeId.startsWith('prop:');

const LOOPS: ReadonlySet<string> = new Set([
	'ForStatement',
	'ForInStatement',
	'ForOfStatement',
	'WhileStatement',
	'DoWhileStatement',
]);
const FUNCTIONS: ReadonlySet<string> = new Set([
	'ArrowFunctionExpression',
	'FunctionExpression',
	'FunctionDeclaration',
]);

// The code a handler runs, an inlined body in place of its call, so source order is run order outside a loop or a function kept for later.
function ownReadsAfterWrite(symbol: WritingSymbol): ReadonlyArray<string> {
	const reads = symbol.reads ?? [];
	const order = handlerOrder(symbol.source);
	const writes = (symbol.writes ?? []).map((write) => order?.writes.get(write.source));
	if (!order || writes.some((places) => !places)) return reads.map((read) => read.graphNodeId);
	const landed = [
		...writes.flatMap((places) => places!),
		...reads.flatMap((read) => (isProp(read.graphNodeId) ? (order.calls.get(read.source) ?? []) : [])),
	];
	return reads.flatMap((read) => {
		const places = order.reads.get(read.source);
		return !places || places.some((at) => landed.some((write) => runsAfter(at, write, order.regions)))
			? [read.graphNodeId]
			: [];
	});
}

type Region = { readonly start: number; readonly end: number; readonly loop: boolean; readonly hoisted: boolean };
type HandlerOrder = {
	// Per authored spelling: where a write to it lands, where a call of it returns, where it is read.
	readonly writes: ReadonlyMap<string, ReadonlyArray<number>>;
	readonly calls: ReadonlyMap<string, ReadonlyArray<number>>;
	readonly reads: ReadonlyMap<string, ReadonlyArray<number>>;
	readonly regions: ReadonlyArray<Region>;
};

function runsAfter(read: number, write: number, regions: ReadonlyArray<Region>): boolean {
	const holds = (region: Region, at: number) => at >= region.start && at <= region.end;
	return (
		read >= write ||
		regions.some((region) =>
			region.loop
				? holds(region, read) && holds(region, write)
				: holds(region, read) || (holds(region, write) && (region.hoisted || read >= region.start)),
		)
	);
}

function handlerOrder(source: string): HandlerOrder | undefined {
	const code = `(${source});`;
	let handler: AnyNode | undefined;
	try {
		const program = parseJavaScriptModule(code, 'handler.ts') as unknown as AnyNode;
		handler = unwrapped((program.body as AnyNode[])[0]?.expression);
	} catch {
		return undefined;
	}
	if (!handler || !isNode(handler.body)) return undefined;
	const writes = new Map<string, number[]>();
	const calls = new Map<string, number[]>();
	const reads = new Map<string, number[]>();
	const regions: Region[] = [];
	const runAtOnce = new Set<AnyNode>();
	const awaited = new Set<AnyNode | undefined>();
	const note = (places: Map<string, number[]>, node: unknown, at: number) => {
		if (!isNode(node)) return;
		const spelling = code.slice(node.start as number, node.end as number);
		places.set(spelling, [...(places.get(spelling) ?? []), at]);
	};
	walkNode(handler.body, (node) => {
		const end = node.end as number;
		if (LOOPS.has(String(node.type)) || (FUNCTIONS.has(String(node.type)) && !runAtOnce.has(node)))
			regions.push({
				start: node.start as number,
				end,
				loop: LOOPS.has(String(node.type)),
				hoisted: node.type === 'FunctionDeclaration',
			});
		if (node.type === 'AwaitExpression') awaited.add(unwrapped(node.argument));
		else if (node.type === 'AssignmentExpression') note(writes, node.left, end);
		else if (node.type === 'UpdateExpression' || (node.type === 'UnaryExpression' && node.operator === 'delete'))
			note(writes, node.argument, end);
		else if (node.type === 'CallExpression') {
			const callee = unwrapped(node.callee);
			if (callee && FUNCTIONS.has(String(callee.type)) && (!callee.async || awaited.has(node)))
				runAtOnce.add(callee);
			note(calls, callee, end);
			note(writes, callee?.object, end);
			for (const argument of node.arguments as AnyNode[]) note(writes, argument, end);
		} else if (node.type === 'Identifier' || node.type === 'MemberExpression')
			note(reads, node, node.start as number);
	});
	return { writes, calls, reads, regions };
}

function unwrapped(node: unknown): AnyNode | undefined {
	let inner = node;
	while (isNode(inner) && (inner.type === 'ParenthesizedExpression' || inner.type === 'ChainExpression'))
		inner = inner.expression;
	return isNode(inner) ? inner : undefined;
}

// A child given a callback may read what the same element passes it, and the next handler of a list what this one wrote.
function readsInTheSameTurn(
	symbol: WritingSymbol,
	symbols: ReadonlyArray<PlannedSymbol>,
	input: SymbolResolverInput,
): ReadonlyArray<string> {
	if (symbol.kind === 'callback-prop')
		return (
			input.semanticGraph.componentEdges
				.find((edge) => edge.id === symbol.componentEdgeId)
				?.props.flatMap((prop) =>
					prop.kind === 'graph-reference' ? [prop.graphNodeId] : [],
				) ?? []
		);
	return symbols.flatMap((other) =>
		other.kind === 'event-handler' &&
		other.hostNodeId === symbol.hostNodeId &&
		other.eventName === symbol.eventName &&
		other.order > symbol.order
			? (other.reads ?? []).map((read) => read.graphNodeId)
			: [],
	);
}
