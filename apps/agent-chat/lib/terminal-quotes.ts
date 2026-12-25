// Lines picked in a terminal and sent along with a message. After T3 Code's lib/terminalContext.ts (MIT).
import { COMPOSER_CONTEXT_TERMINAL_TEXT_MAX_CHARS, type TerminalContextRecord } from '@t3tools/contracts';
import { formatInlineContextReference } from '@t3tools/client-runtime/composer-editor/inline-context-references';
import { sanitizeComposerContextLabel, toKindScopedComposerContextId } from '@t3tools/shared/composerContextReferences';

export interface TerminalQuote {
	readonly id: string;
	readonly terminalId: string;
	readonly terminalLabel: string;
	readonly lineStart: number;
	readonly lineEnd: number;
	readonly text: string;
}

export function quoteLabel({ terminalLabel, lineStart, lineEnd }: TerminalQuote): string {
	return lineStart === lineEnd ? `${terminalLabel} line ${lineStart}` : `${terminalLabel} lines ${lineStart}-${lineEnd}`;
}

const contextId = (quote: TerminalQuote) => toKindScopedComposerContextId('terminal', quote.id);

export function quoteRecord(quote: TerminalQuote): TerminalContextRecord {
	return {
		version: 1,
		contextId: contextId(quote),
		kind: 'terminal',
		label: sanitizeComposerContextLabel(quoteLabel(quote), 'terminal'),
		terminalId: quote.terminalId,
		terminalLabel: quote.terminalLabel,
		lineStart: quote.lineStart,
		lineEnd: quote.lineEnd,
		text: quote.text.slice(0, COMPOSER_CONTEXT_TERMINAL_TEXT_MAX_CHARS),
	};
}

export function withQuotes(text: string, quotes: readonly TerminalQuote[]): string {
	const references = quotes.map((quote) => formatInlineContextReference({ kind: 'terminal', contextId: contextId(quote), label: quoteLabel(quote) }));
	return [references.join(' '), text.trim()].filter((part) => part !== '').join('\n\n');
}

/** The lines a selection covers, counted from 1. Blank rows dragged over at its ends are not part of it. */
export function quotedLines(startRow: number, rowsText: string): { readonly lineStart: number; readonly lineEnd: number } {
	const lines = rowsText.replace(/\r\n/g, '\n').split('\n');
	const first = lines.findIndex((line) => line.length > 0);
	const last = lines.findLastIndex((line) => line.length > 0);
	return { lineStart: startRow + 1 + Math.max(0, first), lineEnd: startRow + 1 + Math.max(0, last) };
}
