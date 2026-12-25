import type { Note } from '#shared/notes.ts';
import { sql } from './db.ts';
import selectNotes from './list-notes.sql';

export async function listNotes(): Promise<Note[]> {
	return await selectNotes.run(sql);
}
