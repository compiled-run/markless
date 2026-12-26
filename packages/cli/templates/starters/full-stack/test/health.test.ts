import { expect, test } from 'vite-plus/test';
import health from '../api/health.ts';

test('GET /api/health answers ok', async () => {
	const response = await health();
	expect(response.status).toBe(200);
	expect(await response.text()).toBe('ok');
});
