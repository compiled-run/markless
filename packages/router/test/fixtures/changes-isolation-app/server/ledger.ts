import { useRequest } from 'nitro/context';

const ledger = ((globalThis as { isolationLedger?: Ledger }).isolationLedger ??= {
	writes: 0,
	owners: { '7': 'alice' },
	sessions: { 'dave-session': 'dave', 'erin-session': 'erin' },
	roles: { dave: 'admin', erin: 'admin' },
});

type Ledger = {
	writes: number;
	owners: Record<string, string>;
	sessions: Record<string, string>;
	roles: Record<string, string>;
};

const cookie = (name: string, header: string | null) => new RegExp(`(?:^|; )${name}=([\\w-]+)`).exec(header ?? '')?.[1];

// The signed-in account, read the way the router's data guide shows: from the request the page is answering.
function account(): string {
	return cookie('user', useRequest().headers.get('cookie')) ?? 'guest';
}

/** The user a server-side session cookie names, while the session lasts. */
export function sessionUser(header: string | null): string | undefined {
	const session = cookie('session', header);
	return session ? ledger.sessions[session] : undefined;
}

export function roleOf(user: string | undefined): string | undefined {
	return user ? ledger.roles[user] : undefined;
}

export function write() {
	ledger.writes += 1;
	return { writes: ledger.writes };
}

export function endSession(header: string | null) {
	const session = cookie('session', header);
	if (session) delete ledger.sessions[session];
	ledger.writes += 1;
}

export function setRole(user: string, role: string) {
	ledger.roles[user] = role;
	ledger.writes += 1;
}

export function reassign(id: string, owner: string) {
	ledger.owners[id] = owner;
	ledger.writes += 1;
}

export function payroll() {
	return { total: 9000 + ledger.writes };
}

export function balance() {
	return { user: account(), total: 100 + ledger.writes };
}

const boardRuns = ((globalThis as { isolationBoardRuns?: Record<string, number> }).isolationBoardRuns ??= {});

/** How many times each board page's load ran on this server. */
export function runsOf(page: string): number {
	return boardRuns[page] ?? 0;
}

// The same for every visitor except one signed in, whom it names: what a public page that greets its account would show.
export function board(page: string) {
	boardRuns[page] = (boardRuns[page] ?? 0) + 1;
	return { page, viewer: account(), writes: ledger.writes };
}

export function job(id: string) {
	return { id, owner: ledger.owners[id] ?? 'nobody', notes: `${ledger.owners[id]}-private-notes-${ledger.writes}` };
}
