export type Note = { id: number; body: string };

export async function loadNotes(): Promise<Note[]> {
	if (import.meta.env.SSR) {
		const { listNotes } = await import('#server/notes.ts');
		return await listNotes();
	}
	const response = await fetch('/api/notes');
	if (!response.ok) throw new Error(await response.text());
	return await response.json();
}
