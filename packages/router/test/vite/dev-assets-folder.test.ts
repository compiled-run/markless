import { expect, test } from 'vitest';
import { resolve } from 'pathe';
import { startFixtureDev } from '../support/fixture-dev.ts';

const root = resolve(import.meta.dirname, '../fixtures/dev-worker-app');

test('the dev server serves a file the app keeps in public/assets', async () => {
	const server = await startFixtureDev(root);
	try {
		const styles = await fetch(`${server.origin}/assets/site.css`);
		expect(styles.status, server.output()).toBe(200);
		expect(styles.headers.get('content-type')).toContain('text/css');
		expect(await styles.text()).toBe('p { color: green; }\n');
		expect((await fetch(`${server.origin}/assets/missing.css`)).status).toBe(404);
	} finally {
		await server.close();
	}
}, 60_000);
