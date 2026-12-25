// What reaches the screen when a terminal's session changes. From T3 Code's ThreadTerminalDrawer.tsx (MIT).
import { readTerminalOutputUpdate, type TerminalOutputCursor, type TerminalSessionState } from '@t3tools/client-runtime/state/terminal';

export interface Screen {
	resetAndWrite(data: string): void;
	write(data: string): void;
	getSelection(): string;
	getSelectionCellCount(): number;
	clearSelection(options?: { source?: 'user' | 'output' }): void;
}

// Reading out a selection of a whole long history on every write would be slow.
const MOST_COMPARED = 3_000;

export function writeOutput(screen: Screen, session: Pick<TerminalSessionState, 'output' | 'version'>, cursor: TerminalOutputCursor): TerminalOutputCursor {
	if (session.version === 0) return cursor;
	const update = readTerminalOutputUpdate(session.output, cursor);
	if (update.type === 'none') return update.cursor;
	const cells = screen.getSelectionCellCount();
	const isCompared = cells <= MOST_COMPARED;
	const selection = cells > 0 && isCompared ? screen.getSelection() : '';
	if (update.type === 'reset') screen.resetAndWrite(update.data);
	else screen.write(update.data);
	if (!isCompared || (cells > 0 && screen.getSelection() !== selection)) screen.clearSelection({ source: 'output' });
	return update.cursor;
}

export function writeNote(screen: Pick<Screen, 'write'>, note: string): void {
	screen.write(`\r\n[terminal] ${note}\r\n`);
}
