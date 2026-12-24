const store = globalThis as typeof globalThis & { __visits?: Map<string, number> };

export function visitsOnServer(room: string, add = 0): number {
	const visits = (store.__visits ??= new Map());
	visits.set(room, (visits.get(room) ?? 1) + add);
	return visits.get(room)!;
}

export async function loadVisits(room: string): Promise<number> {
	if (typeof window === 'undefined') return visitsOnServer(room);
	const response = await fetch(`/api/visits?room=${room}`, { cache: 'no-store' });
	return (await response.json()) as number;
}

export async function addVisit(room: string): Promise<void> {
	await fetch(`/api/visits?room=${room}`, { method: 'POST' });
}
