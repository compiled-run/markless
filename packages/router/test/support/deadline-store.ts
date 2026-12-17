import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export type DeadlineRow = {
	readonly id: number;
	readonly runAt: number;
	status: 'pending' | 'done';
	runs: number;
	ranAt?: number;
};

export type DeadlineStore = {
	readonly url: string;
	readonly rows: DeadlineRow[];
	/** Adds a row the way a separate program would: no server hears of it. */
	add(runAt: number): DeadlineRow;
	/** Whether a server read the next row after the last claim that ran one. */
	readAfterLastRun(): boolean;
	/** How many requests the store has answered. */
	requests(): number;
	/** Resolves once the row has run, with how late it ran. */
	ran(id: number, timeoutMs?: number): Promise<number>;
	close(): Promise<void>;
};

/**
 * An app's tasks table outside the app, answering over HTTP so Node and workerd builds share it; its claim takes each
 * row whose time has come once, as a database's `for update skip locked` does.
 */
export async function startDeadlineStore(): Promise<DeadlineStore> {
	const rows: DeadlineRow[] = [];
	const waiting = new Set<() => void>();
	let requests = 0;
	let lastRun = 0;
	let lastRead = 0;
	const add = (runAt: number) => {
		const row: DeadlineRow = { id: rows.length + 1, runAt, status: 'pending', runs: 0 };
		rows.push(row);
		return row;
	};
	const server = createServer(async (request, response) => {
		let body = '';
		for await (const chunk of request) body += chunk;
		const answer = (value: unknown) => {
			response.setHeader('content-type', 'application/json');
			response.end(JSON.stringify(value));
		};
		const pending = () =>
			rows
				.filter((row) => row.status === 'pending')
				.sort((a, b) => a.runAt - b.runAt || a.id - b.id);
		requests++;
		switch (request.url) {
			case '/rows':
				return answer(add((JSON.parse(body) as { runAt: number }).runAt));
			case '/next':
				lastRead = requests;
				return answer({ runAt: pending()[0]?.runAt ?? null });
			case '/claim': {
				const now = Date.now();
				const row = pending().find((candidate) => candidate.runAt <= now);
				if (!row) return answer(null);
				row.status = 'done';
				row.runs++;
				row.ranAt = now;
				lastRun = requests;
				for (const check of waiting) check();
				return answer(row);
			}
		}
		response.statusCode = 404;
		response.end();
	});
	await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
	return {
		url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
		rows,
		add,
		readAfterLastRun: () => lastRead > lastRun,
		requests: () => requests,
		ran(id, timeoutMs = 10_000) {
			return new Promise((done, fail) => {
				const check = () => {
					const row = rows.find((candidate) => candidate.id === id);
					if (row?.ranAt === undefined) return;
					waiting.delete(check);
					clearTimeout(timer);
					done(row.ranAt - row.runAt);
				};
				const timer = setTimeout(() => {
					waiting.delete(check);
					fail(new Error(`row ${id} did not run within ${timeoutMs} ms`));
				}, timeoutMs);
				waiting.add(check);
				check();
			});
		},
		close: () => new Promise((closed) => server.close(() => closed())),
	};
}
