import type { RuntimeGraph } from '@markless/runtime';
import type { ResumeSymbolContext } from '../resume-types.ts';
import { marklessRowLocal } from './row-bound-path.ts';

type LevelItem = Pick<Parameters<typeof marklessRowLocal>[2], 'rows'> & { readonly name: string };
type CallbackContext = Pick<ResumeSymbolContext, 'locals'> & {
	readonly graph: Pick<RuntimeGraph, 'read'>;
	readonly levelRows?: string;
};

/** A callback a level of a component that renders itself called, reading the items of the rows it was written in. */
export function marklessLevelRows<Context extends CallbackContext>(
	context: Context,
	items: ReadonlyArray<LevelItem>,
): Context {
	const { graph, levelRows } = context;
	if (!levelRows) return context;
	const bound = { rowPieces: [['', '', levelRows.split('r:').length - 1]] } as const;
	const placed = { read: graph.read, marklessPageGraph: graph, marklessInstancePath: levelRows };
	const found = items.map(({ name, rows }) => [name, marklessRowLocal(bound, placed, { rowPiece: 0, rows })]);
	return { ...context, locals: { ...context.locals, ...Object.fromEntries(found) } };
}
