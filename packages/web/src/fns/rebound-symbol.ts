import {
	marklessHostScopePath,
	marklessInstancePath,
	marklessInstanceSegments,
	type MarklessRescopingSymbol,
	type MarklessScopedGraph,
} from './instance-scope.ts';
import { protocolBoundSymbolBase, protocolBoundSymbolPrefix } from '@markless/serializer';
import { marklessThen } from '../ssr-data/awaitable.ts';
import { MARKLESS_SYMBOL_UNKNOWN } from './symbol-unknown.ts';
import type { ResumeSymbol, ResumeSymbolContext } from '../resume-types.ts';

type LoadedSymbol = ResumeSymbol | Promise<ResumeSymbol>;

/** The path above the module that rebound a symbol, or undefined when the asking path did not come through it. */
type OuterPath = (instancePath: string) => string | undefined;

type ReboundSymbol = MarklessRescopingSymbol & {
	readonly marklessBoundId?: string;
	readonly marklessBoundOuter?: OuterPath;
};

/**
 * A composed child's symbol that its edge binds, answered by the edge's bound row so
 * the captures the edge supplies (a callback prop above all) travel with it. That row
 * scopes itself under the edge's own prefix, so the path that asked for it is applied
 * only above that prefix, on the page graph the bound row expects.
 */
export function marklessReboundSymbol(
	loaded: LoadedSymbol,
	prefix: string,
	loadUnbound: () => LoadedSymbol,
	boundId?: string,
): LoadedSymbol {
	return reboundAt(
		loaded,
		(instancePath) => withoutSuffix(instancePath, prefix),
		loadUnbound,
		boundId,
	);
}

/**
 * A child module's answer for a row it binds to a callback prop of its own, which this
 * module handed it to forward: this module's row binds that callback, so it answers
 * instead. The row is spelled from this module's root, so it applies above the child's
 * path, the child's own rows, and the prefix this module's table consumed.
 *
 * `forwarded` is the edge's suffix when every such row is the child's id under it, and
 * the resolver holds only the rows this module republished, so any other id stays the child's.
 */
export function marklessForwardedSymbol(
	loaded: LoadedSymbol,
	forwarded: string | Readonly<Record<string, string>>,
	prefix: string,
	loadLocal: (symbolId: string) => LoadedSymbol,
	asked: string,
): LoadedSymbol {
	return marklessThen(loaded, (symbol): LoadedSymbol => {
		// An arm the browser rendered asks for the child's row by its own id, spelled from the child's root.
		const {
			marklessBoundId: childId = protocolBoundSymbolBase(asked) ? asked : undefined,
			marklessBoundOuter: childOuter = (instancePath: string) => instancePath,
		} = symbol as ReboundSymbol;
		// A row id is one file's own, so a row bound in a file the child places can spell the same id as one of the child's.
		const placedIn = childOuter(marklessInstancePath(asked));
		if (childId === undefined || placedIn === undefined || withoutRows(placedIn)) return symbol;
		const boundId =
			typeof forwarded === 'string'
				? `${protocolBoundSymbolPrefix(childId)}:${forwarded}`
				: Object.hasOwn(forwarded, childId)
					? forwarded[childId]!
					: undefined;
		if (boundId === undefined) return symbol;
		const outer: OuterPath = (instancePath) => {
			const above = childOuter(instancePath);
			return above === undefined ? undefined : withoutSuffix(withoutRows(above), prefix);
		};
		return Promise.resolve(loadLocal(boundId)).then(
			(bound) => reboundAt(bound, outer, () => symbol, boundId, true),
			(error: unknown) => {
				if ((error as { readonly code?: unknown } | undefined)?.code === MARKLESS_SYMBOL_UNKNOWN)
					return symbol;
				throw error;
			},
		);
	});
}

function withoutRows(path: string): string {
	let end = path.length;
	for (const segment of marklessInstanceSegments(path).reverse()) {
		if (!segment.startsWith('r:')) break;
		end -= segment.length;
	}
	return path.slice(0, end);
}

function withoutSuffix(path: string, suffix: string): string | undefined {
	return path.endsWith(suffix) ? path.slice(0, path.length - suffix.length) : undefined;
}

function reboundAt(
	loaded: LoadedSymbol,
	outerOf: OuterPath,
	loadUnbound: () => LoadedSymbol,
	boundId: string | undefined,
	forwarded?: true,
): LoadedSymbol {
	return marklessThen(loaded, (bound): ReboundSymbol => {
		const run = (context: ResumeSymbolContext) => bound(context);
		const { marklessCalls } = bound;
		return Object.assign(run, {
			marklessCalls,
			...(boundId === undefined
				? {}
				: { marklessBoundId: boundId, marklessBoundOuter: outerOf }),
			marklessRescope: (
				instancePath: string,
				scope: (symbol: ResumeSymbol, instancePath: string) => ResumeSymbol,
			): ResumeSymbol => {
				const outer = outerOf(instancePath);
				if (outer === undefined)
					return (context) =>
						marklessThen(loadUnbound(), (raw) => scope(raw, instancePath)(context));
				// Scoping `run` itself would re-enter this rescope and drop the bound row.
				const scopedTo = (path: string) =>
					path ? scope(Object.assign((context: ResumeSymbolContext) => bound(context), { marklessCalls }), path) : run;
				const placedSymbol: ResumeSymbol = (context) => {
					const graph = (context.graph as MarklessScopedGraph | undefined)?.marklessPageGraph ?? context.graph;
					// A graph that says which row its writer stands in places the bound row itself, so the row is not spelled twice.
					const host = (graph as { readonly marklessRowHostPath?: string } | undefined)?.marklessRowHostPath,
						above = host || forwarded ? withoutRows(outer) : outer,
						// The rows a forwarded symbol stands in are this module's own `@for`, known to its row only by the host path.
						placed = graph && !host && above !== outer ? { ...graph, marklessRowHostPath: marklessHostScopePath(instancePath) } : graph;
					return scopedTo(above)({ ...context, graph: placed } as ResumeSymbolContext);
				};
				return Object.assign(placedSymbol, { marklessCalls });
			},
		});
	});
}
