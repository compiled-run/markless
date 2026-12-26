import { expect, test } from 'vitest';
import { resolve } from 'pathe';
import { startFixtureDev } from '../support/fixture-dev.ts';

const root = resolve(import.meta.dirname, '../fixtures/dev-worker-app');
const slowWorker = resolve(import.meta.dirname, '../support/slow-dev-worker.ts');

test('the first page waits for a dev worker that takes over three seconds to start', async () => {
	const server = await startFixtureDev(root, { env: { NODE_OPTIONS: `--import ${slowWorker}` } });
	try {
		const response = await fetch(`${server.origin}/`);
		expect(await response.text(), server.output()).toContain('<p>Home</p>');
		expect(response.status).toBe(200);
	} finally {
		await server.close();
	}
}, 60_000);
