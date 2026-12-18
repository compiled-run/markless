import { expect, test } from 'vitest';
import { RunningSourceCompiles } from '../src/source-compiles.ts';

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

// The server's and the browser's compiles of one page link one after the other, so both link against the same finished children.
test('a second compile of a source starts linking only once the first has ended, and other sources never wait', async () => {
	const compiles = new RunningSourceCompiles();
	const order: string[] = [];
	const endServer = await compiles.turn('/app/pages/jobs.tsrx');
	order.push('server starts');
	const browser = compiles.turn('/app/pages/jobs.tsrx').then((end) => (order.push('browser starts'), end));
	const other = compiles.turn('/app/pages/queue.tsrx').then((end) => (order.push('other page starts'), end));
	await tick();
	expect(order).toEqual(['server starts', 'other page starts']);
	order.push('server ends');
	endServer();
	const endBrowser = await browser;
	expect(order).toEqual(['server starts', 'other page starts', 'server ends', 'browser starts']);
	endBrowser();
	(await other)();
	// A later compile of the page starts at once.
	const again = await Promise.race([compiles.turn('/app/pages/jobs.tsrx'), tick().then(() => undefined)]);
	expect(again).toBeTypeOf('function');
	again!();
});

test('a compile that throws still hands the source to the next compile', async () => {
	const compiles = new RunningSourceCompiles();
	const run = async (fail: boolean) => {
		const end = await compiles.turn('/app/pages/jobs.tsrx');
		try {
			if (fail) throw new Error('compile failed');
			return 'linked';
		} finally {
			end();
		}
	};
	const results = await Promise.allSettled([run(true), run(false)]);
	expect(results.map((result) => result.status)).toEqual(['rejected', 'fulfilled']);
});
