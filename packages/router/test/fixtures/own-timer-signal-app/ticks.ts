const store = globalThis as { ownTimerTicks?: number };

export async function loadTicks(): Promise<{ count: number }> {
	return { count: store.ownTimerTicks ?? 0 };
}

export function tick(): number {
	store.ownTimerTicks = (store.ownTimerTicks ?? 0) + 1;
	return store.ownTimerTicks;
}
