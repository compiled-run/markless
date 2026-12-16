import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import receiveSms from '../../api/webhooks/sms.post.ts';
import { testClock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { listEvents } from '../../server/jobs/events.ts';
import { getJob } from '../../server/jobs/jobs.ts';
import { assignedJob } from '../fixtures/assigned-job.ts';
import { apiContext } from '../support/api.ts';

const secret = 'test-secret-for-sms';
const vendorPhone = '+447700900007';

function post(body: string, headers: Record<string, string> = { 'x-webhook-secret': secret }) {
	const request = new Request('http://localhost/api/webhooks/sms', {
		method: 'POST',
		body,
		headers,
	});
	return receiveSms(apiContext(request, {}));
}

function yesFromVendor(messageId: string) {
	return JSON.stringify({
		type: 'message.received',
		data: { id: messageId, from: vendorPhone, to: '+447700900000', text: 'YES' },
	});
}

beforeEach(() => {
	vi.stubEnv('SMS_WEBHOOK_SECRET', secret);
});

afterEach(() => {
	vi.unstubAllEnvs();
});

test('a duplicate delivery answers the same 200 and starts the job only once', async () => {
	const { jobId } = await assignedJob(testClock(), vendorPhone);

	const first = await post(yesFromVendor('msg-10'));
	const second = await post(yesFromVendor('msg-10'));

	expect([first.status, second.status]).toEqual([200, 200]);
	expect(await second.json()).toEqual(await first.json());
	expect((await getJob(jobId)).state).toBe('in_progress');
	const starts = (await listEvents(jobId)).filter((event) => event.toState === 'in_progress');
	expect(starts).toHaveLength(1);
	expect(await sql`select outcome from sms_replies`).toEqual([{ outcome: 'confirmed' }]);
});

test('a wrong or missing secret answers 401 and records nothing', async () => {
	const { jobId } = await assignedJob(testClock(), vendorPhone);

	expect((await post(yesFromVendor('msg-11'), { 'x-webhook-secret': 'guess' })).status).toBe(401);
	expect((await post(yesFromVendor('msg-11'), {})).status).toBe(401);

	expect((await getJob(jobId)).state).toBe('assigned');
	expect(await sql`select * from webhook_receipts`).toEqual([]);
});

test('a body without a message id answers 400 naming the field', async () => {
	const response = await post(
		JSON.stringify({ type: 'message.received', data: { from: vendorPhone, text: 'YES' } }),
	);
	expect(response.status).toBe(400);
	expect((await response.json()).fields).toHaveProperty(['data.id']);
});

test('a body that is not JSON answers 400', async () => {
	expect((await post('From=%2B447700900007&Body=YES')).status).toBe(400);
});

test('a server started without the secret refuses every message and logs why', async () => {
	vi.stubEnv('SMS_WEBHOOK_SECRET', '');
	const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

	const response = await post(yesFromVendor('msg-12'));

	expect(response.status).toBe(500);
	expect(await response.json()).toEqual({
		message: 'Something went wrong on the server. Try again.',
	});
	expect(String(logged.mock.calls[0]?.[0])).toMatch('SMS_WEBHOOK_SECRET is not set');
	logged.mockRestore();
});
