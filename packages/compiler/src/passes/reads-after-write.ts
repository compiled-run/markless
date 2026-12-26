import type { Node, NodeType } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import type {
	LoweredStateWrite,
	PlannedSymbol,
	ReadAfterWriteDerive,
	SymbolResolverInput,
} from '../artifacts.ts';
import { isFunctionNode, walkNode } from '../ast/nodes.ts';
import { parseJavaScriptModule } from '../js-ast.ts';
import type { SymbolSourceSemanticsReader } from './capture-semantics.ts';

type HandlerSymbol = Extract<PlannedSymbol, { readonly kind: 'event-handler' | 'callback-prop' }>;
/** The code that writes: a handler, a callback, or an inline attach, which is emitted as a handler. */
type WritingCode = Pick<HandlerSymbol, 'source' | 'reads' | 'writes'>;

/**
 * Spec 03: a computed is derived when it is read, so a read after a write sees the write.
 * Names, per handler, callback and inline attach, the sync computeds its writes reach and something reads in the same turn.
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
		const code = writingCode(symbol);
		if (!code) return symbol;
		const written: Landing[] = [...(code.writes ?? [])];
		if (
			(code.reads ?? []).some(
				(read) =>
					isProp(read.graphNodeId) && semantics.read(code.source).invokes(read.source),
			)
		)
			written.push(CALLED_PROP);
		if (written.length === 0) return symbol;

		const reached = (graphNodeId: string, landed: ReadonlyArray<Landing>) =>
			[...upstream(graphNodeId)].some((id) =>
				(derives.get(id)?.dependencies ?? []).some((dependency) =>
					landed.some((write) =>
						write === CALLED_PROP
							? isProp(dependency.graphNodeId)
							: write.graphNodeId === dependency.graphNodeId &&
								sharesValue(write.path, dependency.path),
					),
				),
			);
		const listed = new Set<string>();
		for (const read of [
			...ownReadsAfterWrite(code, written),
			...readsInTheSameTurn(symbol, symbols, input).map((graphNodeId) => ({
				graphNodeId,
				landed: written,
			})),
		])
			for (const id of upstream(read.graphNodeId))
				if (derives.has(id) && reached(id, read.landed)) listed.add(id);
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
		return symbol.kind === 'behavior'
			? { ...symbol, graphAccess: { ...symbol.graphAccess!, readsAfterWrite } }
			: ({ ...symbol, readsAfterWrite } as PlannedSymbol);
	});
}

function writingCode(symbol: PlannedSymbol): WritingCode | undefined {
	if (symbol.kind === 'event-handler' || symbol.kind === 'callback-prop') return symbol;
	if (symbol.kind !== 'behavior' || !symbol.graphAccess || symbol.inputSources.length > 0)
		return undefined;
	const { source = symbol.functionSource, reads, writes } = symbol.graphAccess;
	return { source, reads, writes };
}

/** The computeds a symbol derives again at a read after its writes. */
export function readsAfterWriteOf(symbol: PlannedSymbol): ReadonlyArray<ReadAfterWriteDerive> {
	return (
		(symbol.kind === 'behavior'
			? symbol.graphAccess?.readsAfterWrite
			: 'readsAfterWrite' in symbol
				? symbol.readsAfterWrite
				: undefined) ?? []
	);
}

// What may change under a computed: a state path the handler writes, or whatever a called prop writes.
const CALLED_PROP = 'called-prop';
type Landing = LoweredStateWrite | typeof CALLED_PROP;

const isProp = (graphNodeId: string) => graphNodeId.startsWith('prop:');

// One path holds the other; a write to an array's entry also moves its length.
function sharesValue(written: ReadonlyArray<string>, read: ReadonlyArray<string>): boolean {
	const at = written.findIndex((key, index) => index >= read.length || key !== read[index]);
	return at < 0 || at >= read.length || read[at] === 'length';
}

const LOOPS = [
	'ForStatement',
	'ForInStatement',
	'ForOfStatement',
	'WhileStatement',
	'DoWhileStatement',
] as const satisfies readonly NodeType[];
const LEAVES = ['ReturnStatement', 'ThrowStatement'] as const satisfies readonly NodeType[];

// The code a handler runs, an inlined body in place of its call, so source order is run order outside a loop or a function kept for later.
function ownReadsAfterWrite(
	symbol: WritingCode,
	written: ReadonlyArray<Landing>,
): ReadonlyArray<{ readonly graphNodeId: string; readonly landed: ReadonlyArray<Landing> }> {
	const reads = symbol.reads ?? [];
	const order = handlerOrder(symbol.source);
	if (!order) return reads.map(({ graphNodeId }) => ({ graphNodeId, landed: written }));
	const calledProps = reads.flatMap((read) =>
		isProp(read.graphNodeId) ? (order.calls.get(read.source) ?? []) : [],
	);
	const placesOf = (write: Landing) =>
		write === CALLED_PROP ? calledProps : order.writes.get(write.source);
	return reads.map((read) => {
		const places = order.reads.get(read.source);
		return {
			graphNodeId: read.graphNodeId,
			landed: written.filter((write) => {
				const landings = placesOf(write);
				return (
					!places || !landings || places.some((at) => landings.some((from) => runsAfter(at, from, order)))
				);
			}),
		};
	});
}

type Span = { readonly start: number; readonly end: number };
type Region = Span & { readonly loop: boolean; readonly hoisted: boolean };
type HandlerOrder = {
	// Per authored spelling: where a write to it lands, where a call of it returns, where it is read.
	readonly writes: ReadonlyMap<string, ReadonlyArray<number>>;
	readonly calls: ReadonlyMap<string, ReadonlyArray<number>>;
	readonly reads: ReadonlyMap<string, ReadonlyArray<number>>;
	readonly regions: ReadonlyArray<Region>;
	// A function called where it is written, whose arguments run before its body.
	readonly calledInPlace: ReadonlyArray<{ readonly body: Span; readonly args: Span }>;
	// An `if` arm that ends by leaving its function, and the rest of that function.
	readonly leaving: ReadonlyArray<{ readonly arm: Span; readonly rest: Span }>;
};

const holds = (span: Span, at: number) => at >= span.start && at <= span.end;

function runsAfter(read: number, write: number, order: HandlerOrder): boolean {
	if (
		order.regions.some((region) =>
			region.loop
				? holds(region, read) && holds(region, write)
				: holds(region, read) || (holds(region, write) && (region.hoisted || read >= region.start)),
		) ||
		order.calledInPlace.some(({ body, args }) => holds(args, write) && holds(body, read))
	)
		return true;
	return (
		read >= write &&
		!order.calledInPlace.some(({ body, args }) => holds(body, write) && holds(args, read)) &&
		!order.leaving.some(({ arm, rest }) => holds(arm, write) && holds(rest, read))
	);
}

function handlerOrder(source: string): HandlerOrder | undefined {
	const code = `(${source});`;
	let handler: Node | undefined;
	try {
		const [statement] = parseJavaScriptModule(code, 'handler.ts').body;
		if (statement?.type === 'ExpressionStatement') handler = unwrapped(statement.expression);
	} catch {
		return undefined;
	}
	if (!isFunctionNode(handler) || !handler.body) return undefined;
	const writes = new Map<string, number[]>();
	const calls = new Map<string, number[]>();
	const reads = new Map<string, number[]>();
	const regions: Region[] = [];
	const calledInPlace: { body: Span; args: Span }[] = [];
	const arms: Span[] = [];
	const functions: Span[] = [spanOf(handler.body)];
	// A jump out of an arm, or a `try` around it, may still run what follows.
	const jumps: Span[] = [];
	const tries: Span[] = [];
	const runAtOnce = new Set<Node>();
	const awaited = new Set<Node>();
	const note = (places: Map<string, number[]>, node: Node, at: number) => {
		const spelling = code.slice(node.start, node.end);
		places.set(spelling, [...(places.get(spelling) ?? []), at]);
	};
	walkNode(handler.body, (node: Node) => {
		const { start, end } = node;
		if (isFunctionNode(node)) functions.push(spanOf(node));
		if (node.type === 'TryStatement') tries.push(spanOf(node));
		if (node.type === 'BreakStatement' || node.type === 'ContinueStatement') jumps.push(spanOf(node));
		if (node.type === 'IfStatement')
			for (const arm of [node.consequent, node.alternate])
				if (arm?.type === 'BlockStatement' && is.oneOf(arm.body.at(-1), LEAVES))
					arms.push(spanOf(arm));
		const loop = is.oneOf(node, LOOPS);
		if (loop || (isFunctionNode(node) && !runAtOnce.has(node)))
			regions.push({ start, end, loop, hoisted: node.type === 'FunctionDeclaration' });
		if (node.type === 'AwaitExpression') awaited.add(unwrapped(node.argument));
		else if (node.type === 'AssignmentExpression') note(writes, node.left, end);
		else if (node.type === 'UpdateExpression' || (node.type === 'UnaryExpression' && node.operator === 'delete'))
			note(writes, node.argument, end);
		else if (node.type === 'CallExpression') {
			const callee = unwrapped(node.callee);
			if (isFunctionNode(callee) && (!callee.async || awaited.has(node))) {
				runAtOnce.add(callee);
				calledInPlace.push({
					body: spanOf(callee),
					args: { start: callee.end + 1, end: end - 1 },
				});
			}
			note(calls, callee, end);
			if (callee.type === 'MemberExpression') note(writes, callee.object, end);
			for (const argument of node.arguments) note(writes, argument, end);
		} else if (node.type === 'Identifier' || node.type === 'MemberExpression')
			note(reads, node, start);
	});
	const inside = (inner: Span, outer: Span) => holds(outer, inner.start) && holds(outer, inner.end);
	const leaving = arms.flatMap((arm) => {
		// Walked outside in, so the last one holding the arm is the nearest.
		const left = functions.findLast((span) => inside(arm, span))!;
		return jumps.some((jump) => inside(jump, arm)) ||
			tries.some((span) => inside(arm, span) && inside(span, left))
			? []
			: [{ arm, rest: { start: arm.end + 1, end: left.end } }];
	});
	return { writes, calls, reads, regions, calledInPlace, leaving };
}

const spanOf = ({ start, end }: Node): Span => ({ start, end });

function unwrapped(node: Node): Node {
	let inner = node;
	while (inner.type === 'ParenthesizedExpression' || inner.type === 'ChainExpression')
		inner = inner.expression;
	return inner;
}

// A child given a callback may read what the same element passes it, and the next handler of a list what this one wrote.
function readsInTheSameTurn(
	symbol: PlannedSymbol,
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
	if (symbol.kind !== 'event-handler') return [];
	return symbols.flatMap((other) =>
		other.kind === 'event-handler' &&
		other.hostNodeId === symbol.hostNodeId &&
		other.eventName === symbol.eventName &&
		other.order > symbol.order
			? (other.reads ?? []).map((read) => read.graphNodeId)
			: [],
	);
}
