export type Entry = { id: string; tags: string[] };

const entries: Entry[] = [{ id: 'one', tags: ['new'] }, { id: 'two', tags: [] }];

export function resetEntries(): void {
	entries.splice(0, entries.length, { id: 'one', tags: ['new'] }, { id: 'two', tags: [] });
}

export async function listEntries(): Promise<Entry[]> {
	await Promise.resolve();
	return entries.map((entry) => ({ ...entry }));
}

export async function saveEntry(id: string): Promise<void> {
	await Promise.resolve();
	entries.push({ id, tags: [] });
}

export async function deleteEntry(id: string): Promise<void> {
	await Promise.resolve();
	entries.splice(
		entries.findIndex((entry) => entry.id === id),
		1,
	);
}
