import { useRequest } from 'nitro/context';

const ledger = ((globalThis as { isolationLedger?: { writes: number } }).isolationLedger ??= { writes: 0 });

// The signed-in account, read the way the router's data guide shows: from the request the page is answering.
function account(): string {
	return /(?:^|; )user=([\w-]+)/.exec(useRequest().headers.get('cookie') ?? '')?.[1] ?? 'guest';
}

export function write() {
	ledger.writes += 1;
	return { writes: ledger.writes };
}

export function payroll() {
	return { total: 9000 + ledger.writes };
}

export function balance() {
	return { user: account(), total: 100 + ledger.writes };
}

export function job(id: string) {
	return { id, owner: 'alice', notes: `alice-private-notes-${ledger.writes}` };
}
