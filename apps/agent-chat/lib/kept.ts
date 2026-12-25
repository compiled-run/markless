import type { LineComment } from './line-comments.ts';
import type { TerminalQuote } from './terminal-quotes.ts';

export const NO_COMMENTS: readonly LineComment[] = [];
export const NO_QUOTES: readonly TerminalQuote[] = [];

// A helper because a store may not read `record[key]` itself (MARKLESS_STATE_DYNAMIC_PATH_READ).
export function kept<T>(record: Readonly<Record<string, T>>, key: string, otherwise: T): T {
	return record[key] ?? otherwise;
}
