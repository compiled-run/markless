import { expect, test } from 'vitest';
import { hearChanges } from '../src/changes.ts';
import { endpointHandler } from '../src/vite/runtime/request-handler.ts';
import { taskHandler } from '../src/vite/runtime/task-handler.ts';

const own = 'https://shop.example';

async function answer(method: string, reply: () => unknown, headers: Record<string, string> = {}) {
	let counted = false;
	const stop = hearChanges(() => (counted = true));
	const handler = endpointHandler(async () => reply()) as unknown as (event: object) => Promise<unknown>;
	await handler({ req: new Request(`${own}/api/cart`, { method, headers }), url: new URL(`${own}/api/cart`), context: {} });
	stop();
	return { counted };
}

test.each(['POST', 'PUT', 'PATCH', 'DELETE'])('a %s an api route answers below 400 is a change', async (method) => {
	expect((await answer(method, () => new Response(null, { status: 201 }))).counted).toBe(true);
	expect((await answer(method, () => ({ saved: true }))).counted).toBe(true);
});

test('a write answered with 400 or above, and a read, are not changes', async () => {
	expect((await answer('POST', () => new Response('no', { status: 422 }))).counted).toBe(false);
	expect((await answer('GET', () => new Response('ok'))).counted).toBe(false);
	expect((await answer('HEAD', () => new Response(null))).counted).toBe(false);
});

test('a write refused as cross-site is not a change', async () => {
	const { counted } = await answer('POST', () => new Response(null, { status: 201 }), { 'sec-fetch-site': 'cross-site' });
	expect(counted).toBe(false);
});

test('a Nitro task that finishes is a change, and one that throws is not', async () => {
	let changes = 0;
	const stop = hearChanges(() => changes++);
	const done = taskHandler({ run: () => ({ result: 'sent' }) });
	expect(await done.run({} as never)).toEqual({ result: 'sent' });
	expect(changes).toBe(1);
	const failed = taskHandler({
		run: () => {
			throw new Error('down');
		},
	});
	await expect(failed.run({} as never)).rejects.toThrow('down');
	expect(changes).toBe(1);
	stop();
});
