import type { RuntimeGraph } from '@markless/runtime';
import type { ResumeSymbol, ResumeSymbolContext } from '../resume-types.ts';
import { marklessCallsBack, marklessTrackCallback } from './callback-calls.ts';
import { MARKLESS_SSR_CALLBACKS_PROP } from './callbacks-prop.ts';
import {
	marklessComposerInstancePath,
	marklessInstancePath,
	marklessInstanceScopedGraph,
} from './instance-scope.ts';

type LevelContext = Omit<ResumeSymbolContext, 'graph'> & {
	readonly graph?: RuntimeGraph & {
		readonly marklessPageGraph?: LevelContext['graph'];
		readonly marklessWidgetHostGraph?: RuntimeGraph;
		readonly marklessQualifyGraphNodeId?: (graphNodeId: string) => string;
	};
	readonly levelCalls?: Promise<void>[];
	readonly levelRows?: string;
};
type LevelRoute = { readonly kind: 'callback-route'; readonly name: string };
type Relaying = NonNullable<ResumeSymbol['marklessCalls']> & { readonly relays?: string };

/** A symbol of a component that renders itself, whose level's callbacks load before it starts. One that only hands a callback on names it in `relays`. */
export function marklessLevelCalls(
	names: ReadonlyArray<string>,
	run: ResumeSymbol,
	relays?: string,
): ResumeSymbol {
	const symbol = marklessCallsBack(
		{
			captureSlots: names.map((name) => ({
				route: { kind: 'callback-route', name } satisfies LevelRoute,
			})),
		},
		(context, pending) => ({
			pending,
			target: (route) => levelTarget(context, (route as LevelRoute).name),
		}),
		(context, { pending }) => run({ ...context, levelCalls: pending } as LevelContext),
	);
	const calls = symbol.marklessCalls!;
	return Object.assign(symbol, {
		marklessCalls: Object.assign<typeof calls, { relays?: string }>(
			(...prepare) => calls(...prepare),
			{ relays },
		),
	});
}

/** The callback this level of a component that renders itself was given, as a function; undefined when it was given none. */
export function marklessLevelCallback(
	context: LevelContext,
	name: string,
): ((...args: unknown[]) => unknown) | undefined {
	const target = levelTarget(context, name);
	if (!target || !given(context, name)) return undefined;
	const [id, to] = target;
	return (...args) =>
		marklessTrackCallback(context.levelCalls ?? [], context.invokeSymbol!(id, { ...to, args }));
}

// A graph's own path starts at the file its component was imported from; qualifying nothing answers the whole one.
const levelOf = (graph: LevelContext['graph']) => graph!.marklessQualifyGraphNodeId?.('') ?? '';

// A dispatch may put its row into the page graph, but a callback's id already spells the rows it stands in.
function pageOf({ graph }: LevelContext): RuntimeGraph {
	const page = graph!.marklessPageGraph ?? graph!;
	return page.marklessWidgetHostGraph ?? page;
}

// The id of the callback a level was given: the component that placed the level wrote it. A served id may spell that place from the root of a part drawn later, so it is read from the level's own.
function callbackId(graph: RuntimeGraph, level: string, name: string): string | undefined {
	const id = graph.read('prop:props', [MARKLESS_SSR_CALLBACKS_PROP, name]);
	return typeof id === 'string'
		? marklessComposerInstancePath(level) + id.slice(marklessInstancePath(id).length)
		: undefined;
}

function levelTarget(
	context: LevelContext,
	name: string,
): readonly [string, LevelContext] | undefined {
	const level = levelOf(context.graph);
	const id = callbackId(context.graph!, level, name);
	if (!id) return undefined;
	const levelRows = /^(?:r:[^:]*:)*/.exec(level.slice(marklessComposerInstancePath(level).length))![0];
	return [id, { ...context, graph: pageOf(context), levelRows }];
}

// A level that hands on a callback it was not given hands on none.
function given(context: LevelContext, name: string): boolean {
	let graph: LevelContext['graph'] = context.graph!;
	for (let prop: string | undefined = name; prop !== undefined; ) {
		const level: string = levelOf(graph);
		const id = callbackId(graph!, level, prop);
		if (!id) return false;
		prop = (context.readyCallbacks?.get(id)?.marklessCalls as Relaying | undefined)?.relays;
		graph = marklessInstanceScopedGraph(pageOf(context), marklessComposerInstancePath(level));
	}
	return true;
}
