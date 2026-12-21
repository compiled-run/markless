// An in-page stand-in for the app's API under /grid/: every browser request waits until the test answers it.
export type Row = { readonly id: string; readonly label: string };
export type Board = {
	readonly subject: string;
	readonly round: number;
	readonly title: string;
	readonly parity: 'even' | 'odd';
	readonly items: ReadonlyArray<Row>;
};

type Waiting = { readonly request: string; readonly answer: (refused?: true) => void };

type Server = {
	log: string[];
	waiting: Waiting[];
	saved: Map<string, string[]>;
	/** Every child that derived from a board, with the arm it was written for and the parity it saw. */
	derives: string[];
	/** Every row detail the browser asked for, answered at once. */
	details: string[];
};

const shared = globalThis as typeof globalThis & { __gridServer?: Server };
export const server: Server = (shared.__gridServer ??= { log: [], waiting: [], saved: new Map(), derives: [], details: [] });

export function resetServer(): void {
	server.log = [];
	server.waiting = [];
	server.saved = new Map();
	server.derives = [];
	server.details = [];
}

export function boardFor(subject: string, round: number, saved: ReadonlyArray<string> = []): Board {
	const base = subject === 'a' ? ['one', 'two'] : ['three'];
	return {
		subject,
		round,
		title: `${subject} round ${round}`,
		parity: round % 2 === 0 ? 'even' : 'odd',
		items: [...base, ...saved].map((label) => ({ id: `${subject}-${label}`, label: `${subject} ${label}` })),
	};
}

export const boardRequest = (subject: string, round: number) => `GET /grid/board?subject=${subject}&round=${round}`;
export const saveRequest = (subject: string) => `POST /grid/save ${subject}`;
export const failRequest = (subject: string) => `POST /grid/fail ${subject}`;

/** Answers the oldest waiting request named `request`; the caller polls until one is waiting. */
export function release(request: string, refused?: true): boolean {
	const found = server.waiting.find((each) => each.request === request);
	if (!found) return false;
	server.waiting.splice(server.waiting.indexOf(found), 1);
	found.answer(refused);
	return true;
}

/** Answers the oldest waiting request named `request` with a failure. */
export const refuse = (request: string) => release(request, true);

export const waitingRequests = () => server.waiting.map((each) => each.request);

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function held(request: string): Promise<true | undefined> {
	server.log.push(request);
	return new Promise((answer) => server.waiting.push({ request, answer }));
}

const BROKEN = 'The board broke';

async function answer(url: URL, method: string, body: string): Promise<Response> {
	if (method === 'GET' && url.pathname === '/grid/detail') {
		const id = url.searchParams.get('id') ?? '';
		server.details.push(id);
		return json({ id, note: `detail of ${id}` });
	}
	if (method === 'GET') {
		const subject = url.searchParams.get('subject') ?? '';
		const round = Number(url.searchParams.get('round'));
		if (await held(`GET ${url.pathname}${url.search}`)) return json({ error: BROKEN }, 500);
		return json(boardFor(subject, round, server.saved.get(subject)));
	}
	if (url.pathname === '/grid/fail') {
		server.log.push(failRequest(body));
		return json({ error: 'The save was refused' }, 422);
	}
	await held(saveRequest(body));
	const saved = server.saved.get(body) ?? [];
	server.saved.set(body, [...saved, `saved ${saved.length + 1}`]);
	return json({ ok: true });
}

// Installed before the runtime wraps fetch, so its write watch sees these calls as the page's own.
export function installServer(): void {
	const real = globalThis.fetch;
	if ((real as { __gridStub?: true }).__gridStub) return;
	const stub = async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = new URL(input instanceof Request ? input.url : String(input), location.href);
		if (!url.pathname.startsWith('/grid/')) return real(input, init);
		const method = (init?.method ?? 'GET').toUpperCase();
		return answer(url, method, String(init?.body ?? ''));
	};
	(stub as { __gridStub?: true }).__gridStub = true;
	globalThis.fetch = stub as typeof fetch;
}

type ServerHold = { armed: boolean; waiting: Array<() => void> };
const serverHold: ServerHold = ((shared as { __gridHold?: ServerHold }).__gridHold ??= { armed: false, waiting: [] });

/** From now until releaseServerLoads(), a server render's boards wait, so its first send goes out with their @pending arms. */
export function holdServerLoads(): void {
	serverHold.armed = true;
}

export function releaseServerLoads(): number {
	serverHold.armed = false;
	const waiting = serverHold.waiting.splice(0);
	for (const done of waiting) done();
	return waiting.length;
}

export async function loadBoard(subject: string, round: number): Promise<Board> {
	// The server render answers after a turn, or once released while a test holds server loads.
	if (typeof window === 'undefined') {
		if (serverHold.armed) await new Promise<void>((done) => serverHold.waiting.push(done));
		await new Promise((resolve) => setTimeout(resolve, 30));
		return boardFor(subject, round);
	}
	const response = await fetch(`/grid/board?subject=${subject}&round=${round}`);
	if (!response.ok) throw new Error(((await response.json()) as { error: string }).error);
	return (await response.json()) as Board;
}

/** A board the server render fails to load; in the browser it loads unless the test refuses it. */
export async function loadFragileBoard(subject: string, round: number): Promise<Board> {
	if (typeof window === 'undefined') throw new Error(BROKEN);
	return loadBoard(subject, round);
}

export async function saveRow(subject: string): Promise<void> {
	const response = await fetch('/grid/save', { method: 'POST', body: subject });
	if (!response.ok) throw new Error('The save failed');
}

export async function failSave(subject: string): Promise<void> {
	const response = await fetch('/grid/fail', { method: 'POST', body: subject });
	if (!response.ok) throw new Error(((await response.json()) as { error: string }).error);
}

/** Records a child's derive in the browser; returns the label it shows. */
export function derive(arm: string, board: Board): string {
	if (typeof window !== 'undefined') server.derives.push(`${arm}:${board.parity}`);
	return `${arm} card for ${board.title}`;
}

export async function loadDetail(id: string): Promise<{ id: string; note: string }> {
	if (typeof window === 'undefined') return { id, note: `detail of ${id}` };
	const response = await fetch(`/grid/detail?id=${id}`);
	return (await response.json()) as { id: string; note: string };
}
