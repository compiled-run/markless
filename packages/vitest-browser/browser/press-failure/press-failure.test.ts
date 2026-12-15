import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { poll } from '../back-revalidate/support.ts';
import { click, frames, text } from '../hold-after-save/support.ts';
import JobPage from './job-page.tsrx';
import { installServer, resetServer, server } from './server.ts';

// A press's failure opens @catch, and another press's reload that changes what the block shows does not close it.
installServer();
beforeEach(() => resetServer());
afterEach(async () => {
	resetServer();
	await cleanup();
});

async function ready(mode: 'CSR' | 'SSR') {
	await (mode === 'CSR' ? render(JobPage) : renderSSR(JobPage));
	await expect.poll(() => text('[data-status]'), poll).toBe('pending');
	server.open = false;
}
async function answer(queue: 'saves' | 'reads', status = 200) {
	await expect.poll(() => server[queue].length, poll).toBeGreaterThan(0);
	server[queue].shift()!.answer(status);
}
async function approveFailsWhileRejectIsOut() {
	click('[data-approve]');
	await expect.poll(() => server.saves.length, poll).toBe(1);
	click('[data-reject]');
	await expect.poll(() => server.saves.length, poll).toBe(2);
	await answer('saves', 409);
	await answer('saves');
}

// The reload's changed answer runs the block's gate again, which closes the @catch; true on main before the fix.
for (const mode of ['CSR', 'SSR'] as const) {
	test.fails(`${mode}: the first press fails while the second is out, and the second press's reload changes the answer: the failure stays shown`, async () => {
		await ready(mode);
		await approveFailsWhileRejectIsOut();
		await answer('reads');
		await expect.poll(() => text('[data-status]'), poll).toBe('rejected');
		await frames(5);
		expect(server.job.quote).toBe('rejected');
		expect(text('[data-error]')).toContain('The quote has expired');
	});

	test.fails(`${mode}: reset clears the kept failure without fetching again`, async () => {
		await ready(mode);
		await approveFailsWhileRejectIsOut();
		await answer('reads');
		await expect.poll(() => text('[data-error]'), poll).toContain('The quote has expired');
		click('[data-dismiss]');
		await expect.poll(() => text('[data-error]'), poll).toBe(null);
		await frames(3);
		expect(text('[data-status]')).toBe('rejected');
		expect(server.reads.length).toBe(0);
	});
}
