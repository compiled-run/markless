import type { RuntimeGraph } from '@markless/runtime';
import { marklessComposerInstancePath, marklessInstancePath } from './instance-scope.ts';

/** The prop a component edge hands its child the ids of its callback symbols under. */
export const MARKLESS_SSR_CALLBACKS_PROP = '__marklessSsrCallbacks';

type LevelContext = {
	readonly graph: Pick<RuntimeGraph, 'read'> & {
		readonly marklessPageGraph?: unknown;
		readonly marklessInstancePath?: string;
	};
	readonly invokeSymbol?: (symbolId: string, context: unknown) => unknown;
};

/** The callback this level of a component that renders itself was given, as a function; undefined when it was given none. */
export function marklessLevelCallback(
	context: LevelContext,
	name: string,
): ((...args: unknown[]) => unknown) | undefined {
	const given = context.graph.read('prop:props', [MARKLESS_SSR_CALLBACKS_PROP, name]);
	if (typeof given !== 'string') return undefined;
	const graph = context.graph.marklessPageGraph ?? context.graph;
	const level = context.graph.marklessInstancePath ?? '';
	// The component that placed this level wrote the callback. A given id may spell that place from the root of a part drawn later, so it is read from the level's own.
	const writer = marklessComposerInstancePath(level);
	const id = writer + given.slice(marklessInstancePath(given).length);
	const levelRowKeys = /^(?:r:[^:]*:)*/.exec(level.slice(writer.length))![0].split(':').filter((_, index) => index % 2).map(decodeURIComponent);
	return (...args) => context.invokeSymbol!(id, { ...context, graph, args, levelRowKeys });
}
