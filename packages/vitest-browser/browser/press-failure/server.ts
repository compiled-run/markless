// An in-page jobs API under /press-failure/: every read and every decision waits until the test answers it.
export type QuoteStatus = 'pending' | 'approved' | 'rejected';
export type Job = { id: string; title: string; quote: QuoteStatus };

type Waiting = { readonly what: string; readonly answer: (status?: number) => void };
type Server = { job: Job; reads: Waiting[]; saves: Waiting[]; open: boolean; posts: string[]; generation: number };

const fresh = (): Job => ({ id: 'j1', title: 'Fix the boiler', quote: 'pending' });
const shared = globalThis as typeof globalThis & { __pressFailureServer?: Server };
export const server: Server = (shared.__pressFailureServer ??= {
	job: fresh(),
	reads: [],
	saves: [],
	open: true,
	posts: [],
	generation: 0,
});

export function resetServer(): void {
	server.generation++;
	for (const waiting of [...server.reads.splice(0), ...server.saves.splice(0)]) waiting.answer();
	Object.assign(server, { job: fresh(), open: true, posts: [] });
}

function wait(queue: Waiting[], what: string): Promise<number> {
	if (server.open) return Promise.resolve(200);
	return new Promise((done) => queue.push({ what, answer: (status = 200) => done(status) }));
}

async function respond(method: string, body: string): Promise<Response> {
	if (method === 'GET') {
		const seen = { ...server.job };
		await wait(server.reads, 'read');
		return Response.json(seen);
	}
	server.posts.push(body);
	const decision = (body.startsWith('decision=') ? body.slice('decision='.length) : body) as QuoteStatus;
	const generation = server.generation;
	const status = await wait(server.saves, decision);
	if (status >= 400) return new Response('The quote has expired', { status, headers: { 'content-type': 'text/plain' } });
	if (generation === server.generation) server.job = { ...server.job, quote: decision };
	return Response.json(server.job);
}

// Installed before the runtime wraps fetch, so its write watch sees these calls as the page's own.
export function installServer(): void {
	const real = globalThis.fetch;
	if ((real as { __pressFailureStub?: true }).__pressFailureStub) return;
	const stub = async (input: RequestInfo | URL, init?: RequestInit) => {
		const request = input instanceof Request ? input : undefined;
		const url = new URL(request ? request.url : String(input), location.href);
		if (!url.pathname.startsWith('/press-failure/')) return real(input, init);
		const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
		const body = init?.body !== undefined ? String(init.body) : request ? await request.text() : '';
		return respond(method, body);
	};
	(stub as { __pressFailureStub?: true }).__pressFailureStub = true;
	globalThis.fetch = stub as typeof fetch;
}

export async function loadJob(): Promise<Job> {
	if (typeof window === 'undefined') return { ...server.job };
	const response = await fetch('/press-failure/jobs/j1');
	if (!response.ok) throw new Error('Job unavailable');
	return (await response.json()) as Job;
}

export async function decideQuote(decision: QuoteStatus): Promise<void> {
	const response = await fetch('/press-failure/jobs/j1/quote', { method: 'POST', body: decision });
	if (!response.ok) throw new Error(await response.text());
}
