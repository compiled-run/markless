export type Candidate = { readonly vendor: string; readonly cents: number };
export type Entry = {
	readonly id: number;
	readonly kind: 'decision' | 'moved';
	readonly createdAt: Date;
	readonly candidates: readonly Candidate[];
	readonly tags: readonly string[];
};
export type Detail = { readonly title: string; readonly loadedAt: number; readonly entries: readonly Entry[] };

const at = new Date('2026-01-02T03:04:05Z');
const first: Entry[] = [
	{ id: 1, kind: 'moved', createdAt: at, candidates: [], tags: ['m'] },
	{ id: 2, kind: 'decision', createdAt: at, candidates: [{ vendor: 'a', cents: 1 }, { vendor: 'b', cents: 2 }, { vendor: 'c', cents: 3 }], tags: ['x', 'y', 'z'] },
	{ id: 3, kind: 'decision', createdAt: at, candidates: [{ vendor: 'd', cents: 4 }, { vendor: 'e', cents: 5 }], tags: ['v', 'w'] },
];
// Entry 2 gains one candidate, loses one and reorders the rest.
const changed: Entry[] = first.map((entry) =>
	entry.id === 2
		? { ...entry, candidates: [{ vendor: 'c', cents: 3 }, { vendor: 'a', cents: 1 }, { vendor: 'n', cents: 9 }], tags: ['z', 'x', 'q'] }
		: entry,
);
let loads = 0;

// Every load answers a fresh copy with its own stamp, as a reload from the network does; the browser's never repeat the server's.
export async function loadDetail(): Promise<Detail> {
	const browser = typeof window !== 'undefined';
	if (browser) await new Promise((resolve) => setTimeout(resolve, 5));
	const answer = browser && (globalThis as { __changed?: true }).__changed ? changed : first;
	return structuredClone({ title: 'Boiler', loadedAt: (browser ? 1_000_000 : 0) + ++loads, entries: answer });
}

export async function loadRuns(): Promise<{ readonly count: number }> {
	if (typeof window !== 'undefined') await new Promise((resolve) => setTimeout(resolve, 5));
	return { count: 2 };
}

export function candidateLines(entry: Entry): string[] {
	return entry.candidates.map((candidate) => `${entry.id}-${candidate.vendor}`);
}

export function entryTitle(entry: Entry): string {
	return entry.kind === 'decision' ? 'Decided' : 'Moved';
}

export function formatTime(when: Date): string {
	return when.toISOString().slice(11, 16);
}
