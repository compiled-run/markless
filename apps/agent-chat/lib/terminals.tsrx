// The terminals under the conversation: what the drawer shows, and lines picked in it that wait to be sent.
import { shared, state } from '@markless/core';
import { toaster } from '@markless/ui';
import { focusMessageBox } from './focus.ts';
import { kept, NO_QUOTES } from './kept.ts';
import { randomUUID } from './t3-client.ts';
import { startTerminals, terminalDesk } from './terminal-desk.ts';
import type { TerminalCommand } from './terminal-keys.ts';
import type { TerminalQuote } from './terminal-quotes.ts';
import { NO_VIEW, type TerminalsView } from './terminal-session.ts';

export const terminals = shared(
	() => {
		const toasts = toaster.state();
		const box = state({ view: NO_VIEW as TerminalsView, quotes: {} as Readonly<Record<string, readonly TerminalQuote[]>> });

		return {
			...box,

			watch(origin: string, threadId: string) {
				const stop = startTerminals(origin, threadId, (view) => {
					box.view = view;
				});
				return () => {
					stop();
					box.view = NO_VIEW;
				};
			},
			run(command: TerminalCommand) {
				const wasOpen = box.view.isOpen;
				terminalDesk()?.run(command);
				if (command === 'toggle' && wasOpen) focusMessageBox();
			},
			activate(id: string) {
				terminalDesk()?.activate(id);
			},
			reveal(id: string) {
				terminalDesk()?.reveal(id);
			},
			askToClose(id: string) {
				terminalDesk()?.askToClose(id);
				if (box.view.count === 0) focusMessageBox();
			},
			answerClose(isConfirmed: boolean) {
				terminalDesk()?.answerClose(isConfirmed);
				if (box.view.count === 0) focusMessageBox();
			},
			place(node: HTMLElement, id: string) {
				return terminalDesk()?.place(node, id);
			},
			resize(height: number) {
				terminalDesk()?.resizeDrawer(height);
			},

			/** Output can move the picked rows while the menu is open, so what is quoted must still be what was picked. */
			quote(terminalId: string, pickedText: string) {
				const picked = terminalDesk()?.view(terminalId)?.selection();
				if (!picked || picked.raw !== pickedText) return;
				const { threadId } = box.view;
				const quote = { id: randomUUID(), terminalId, terminalLabel: terminalDesk()!.label(terminalId), lineStart: picked.lineStart, lineEnd: picked.lineEnd, text: picked.text };
				box.quotes = { ...box.quotes, [threadId]: [...kept(box.quotes, threadId, NO_QUOTES), quote] };
				terminalDesk()?.view(terminalId)?.clearSelection();
				focusMessageBox();
			},
			refuseQuote() {
				toasts.queue = toaster.say(toasts.queue, "Terminal output can't be added to a question answer.", { id: 'terminal', description: 'Answer or dismiss the question first, then add it to chat.' });
			},
			removeQuote(threadId: string, id: string) {
				box.quotes = { ...box.quotes, [threadId]: kept(box.quotes, threadId, NO_QUOTES).filter((quote) => quote.id !== id) };
			},
			setQuotes(threadId: string, quotes: readonly TerminalQuote[]) {
				box.quotes = { ...box.quotes, [threadId]: quotes };
			},
		};
	},
	{ scope: 'app' },
);

export function quotesOf(quotes: Readonly<Record<string, readonly TerminalQuote[]>>, threadId: string): readonly TerminalQuote[] {
	return kept(quotes, threadId, NO_QUOTES);
}
