import type {
	PlannedSymbol,
	ReadAfterWriteDerive,
	SourceSpan,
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
			...ownReadsAfterWrite(symbol, input, invokesProp),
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

const REPEATING_NODES: ReadonlySet<string> = new Set([
	'ForStatement',
	'ForInStatement',
	'ForOfStatement',
	'WhileStatement',
	'DoWhileStatement',
	'ArrowFunctionExpression',
	'FunctionExpression',
	'FunctionDeclaration',
]);

// A read the source places before every write never needs a new value, unless a loop or a nested function can come back to it.
function ownReadsAfterWrite(
	symbol: WritingSymbol,
	input: SymbolResolverInput,
	invokesProp: boolean,
): ReadonlyArray<string> {
	const reads = symbol.reads ?? [];
	const span = symbol.sourceSpan;
	const writes = (symbol.writes ?? []).map((write) => write.sourceSpan);
	const landed = invokesProp || !span ? undefined : writeEnds(symbol.source, span);
	if (
		!landed ||
		!span ||
		!writes.every((write) => write !== undefined && contains(span, write)) ||
		!reads.every((read) => read.sourceSpan !== undefined && contains(span, read.sourceSpan))
	)
		return reads.map((read) => read.graphNodeId);
	const firstLanded = Math.min(...writes.map((write) => landed(write!)));
	const names = new Set(reads.map((read) => read.graphNodeId));
	// The symbol keeps one read per spelling; every authored one counts here.
	return (input.stateLowering?.reads ?? []).flatMap((read) =>
		names.has(read.graphNodeId) &&
		read.sourceSpan &&
		contains(span, read.sourceSpan) &&
		read.sourceSpan.start >= firstLanded
			? [read.graphNodeId]
			: [],
	);
}

const WRITING_NODES: ReadonlySet<string> = new Set([
	'AssignmentExpression',
	'CallExpression',
	'UpdateExpression',
]);

// Where each write lands: past the value it assigns or the arguments it passes. Undefined when source order does not decide.
function writeEnds(source: string, span: SourceSpan): ((write: SourceSpan) => number) | undefined {
	if (source.length !== span.end - span.start) return undefined;
	let handler: AnyNode | undefined;
	try {
		const program = parseJavaScriptModule(`(${source});`, 'handler.ts') as unknown as AnyNode;
		handler = (program.body as AnyNode[])[0]?.expression as AnyNode | undefined;
	} catch {
		return undefined;
	}
	while (handler?.type === 'ParenthesizedExpression') handler = handler.expression as AnyNode;
	if (!isNode(handler) || !isNode(handler.body)) return undefined;
	let repeats = false;
	const ends = new Map<number, number>();
	// The snippet carries one leading parenthesis.
	const at = (offset: unknown) => (offset as number) - 1 + span.start;
	walkNode(handler.body, (node) => {
		repeats ||= REPEATING_NODES.has(String(node.type));
		// Outer nodes come first, so the innermost one that starts here is kept.
		if (WRITING_NODES.has(String(node.type))) ends.set(at(node.start), at(node.end));
	});
	return repeats ? undefined : (write) => Math.max(write.end, ends.get(write.start) ?? 0);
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

function contains(container: SourceSpan, child: SourceSpan): boolean {
	return (
		container.filename === child.filename &&
		child.start >= container.start &&
		child.end <= container.end
	);
}
