import { noteOnServer, type Note } from './store.ts';

export async function loadNote(): Promise<Note> {
	if (typeof window === 'undefined') return { ...noteOnServer() };
	return (await fetch('/api/note', { cache: 'no-store' })).json();
}
