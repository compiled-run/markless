// A stand-in for a connection pool. The ledger lives on globalThis so it outlives every re-evaluation it counts.
type Ledger = { opened: number; closed: number; live: number[] };

const ledger: Ledger = ((globalThis as { resourceLedger?: Ledger }).resourceLedger ??= {
	opened: 0,
	closed: 0,
	live: [],
});

export type FakeResource = { readonly id: number; readonly name: string; close(): void };

export function openResource(name: string): FakeResource {
	ledger.opened += 1;
	const id = ledger.opened;
	ledger.live.push(id);
	return {
		id,
		name,
		close() {
			ledger.closed += 1;
			ledger.live = ledger.live.filter((open) => open !== id);
		},
	};
}

export function readLedger(): Ledger {
	return { ...ledger, live: [...ledger.live] };
}
