import { afterEach, expect, test } from 'vitest';
import { createFencePool } from './fence-pool.ts';

const unhandled: unknown[] = [];
const record = (reason: unknown) => unhandled.push(reason);
afterEach(() => {
	process.off('unhandledRejection', record);
	unhandled.length = 0;
});

test('closing the pool with fences waiting lets them render and leaves no rejection unhandled', async () => {
	process.on('unhandledRejection', record);
	const pool = createFencePool({ cacheDir: false, workers: 1 });
	const first = pool.render('const a: number = 1;', 'ts');
	const second = pool.render('a { color: red; }', 'css');
	const closed = pool.close();
	// Awaited one at a time, as a page's transform may: the second has no handler while the first is awaited.
	const html = [await first, await second];
	await closed;
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(unhandled).toEqual([]);
	expect(html[0]).toContain('shiki');
	expect(html[1]).toContain('red');
	expect(await pool.render('a { color: blue; }', 'css')).toContain('blue');
	await pool.close();
}, 60000);
