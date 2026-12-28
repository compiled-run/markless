import type { RuntimeGraph } from '@markless/runtime';
import type { ResumeSymbolContext } from '../resume-types.ts';
import { marklessItemByKeys, type RowLocalRoute } from './row-bound-path.ts';

type CallbackContext = Pick<ResumeSymbolContext, 'locals'> & {
	readonly graph: Pick<RuntimeGraph, 'read'>;
	readonly levelRowKeys?: ReadonlyArray<string>;
};

/** A callback a level of a component that renders itself called, reading the items of the rows it was written in. */
export function marklessLevelRows<Context extends CallbackContext>(
	context: Context,
	items: ReadonlyArray<{ readonly name: string; readonly rows: NonNullable<RowLocalRoute['rows']> }>,
): Context {
	const keys = context.levelRowKeys;
	if (!keys) return context;
	const found = items.map(({ name, rows }) => [name, marklessItemByKeys(context.graph, rows, keys)]);
	return { ...context, locals: { ...context.locals, ...Object.fromEntries(found) } };
}
