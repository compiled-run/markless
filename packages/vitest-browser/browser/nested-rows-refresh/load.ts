import type { Entry } from './history.tsrx';

const first: Entry[] = [
	{ id: 2, kind: 'detail', notes: ['d', 'e'], tags: ['v', 'w'] },
	{ id: 1, kind: 'detail', notes: ['a', 'b', 'c'], tags: ['x', 'y', 'z'] },
	{ id: 3, kind: 'plain', notes: [], tags: [] },
];
const changed: Entry[] = first.map((entry) =>
	entry.id === 1 ? { ...entry, notes: ['c', 'a', 'n'], tags: ['z', 'x', 'q'] } : entry,
);
export const counts = { presses: 0, loads: 0 };
let answer = first;

export function resetLoads(): void {
	counts.loads = 0;
	answer = first;
}

export function pressed(): void {
	counts.presses++;
}

export function useChanged(): void {
	answer = changed;
}

// A fresh copy stamped with when it loaded, as a reload from the network answers.
export async function loadEntries(): Promise<{ readonly loadedAt: number; readonly entries: Entry[] }> {
	await new Promise((done) => setTimeout(done, 5));
	return { loadedAt: ++counts.loads, entries: structuredClone(answer) };
}

export async function loadRuns(): Promise<{ readonly count: number }> {
	await new Promise((done) => setTimeout(done, 5));
	return { count: 2 };
}
