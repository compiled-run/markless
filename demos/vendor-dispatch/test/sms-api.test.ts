import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import receiveSms from '../api/webhooks/sms.post.ts';
import { sql } from '../server/db.ts';
import { apiContext } from './support/api.ts';

const confirmCalls = vi.hoisted(() => [] as number[]);

vi.mock('../server/inbound-seams.ts', () => ({
	assignmentAnswers: {
		confirmAssignment: async (_transaction: unknown, vendorId: number) => {
			confirmCalls.push(vendorId);
			return 41;
		},
		declineAssignment: async () => null,
	},
}));

const secret = 'test-secret-for-sms';

function post(body: string, headers: Record<string, string> = { 'x-webhook-secret': secret }) {
	const request = new Request('http://localhost/api/webhooks/sms', { method: 'POST', body, headers });
	return receiveSms(apiContext(request));
}

function yesFromVendor(messageId: string) {
	return JSON.stringify({
		type: 'message.received',
		data: { id: messageId, from: '+447700900007', to: '+447700900000', text: 'YES' },
	});
}

beforeEach(async () => {
	vi.stubEnv('SMS_WEBHOOK_SECRET', secret);
	confirmCalls.length = 0;
	await sql`insert into vendor_phones (phone, vendor_id) values ('+447700900007', 7)`;
});

afterEach(() => {
	vi.unstubAllEnvs();
});

test('a duplicate delivery answers the same 200 and confirms only once', async () => {
	const first = await post(yesFromVendor('msg-10'));
	const second = await post(yesFromVendor('msg-10'));
	expect([first.status, second.status]).toEqual([200, 200]);
	expect(await second.json()).toEqual(await first.json());
	expect(confirmCalls).toEqual([7]);
	expect(await sql`select outcome from sms_replies`).toEqual([{ outcome: 'confirmed' }]);
});

test('a wrong or missing secret answers 401 and records nothing', async () => {
	expect((await post(yesFromVendor('msg-11'), { 'x-webhook-secret': 'guess' })).status).toBe(401);
	expect((await post(yesFromVendor('msg-11'), {})).status).toBe(401);
	expect(confirmCalls).toEqual([]);
	expect(await sql`select * from webhook_receipts`).toEqual([]);
});

test('a body without a message id answers 400 naming the field', async () => {
	const response = await post(JSON.stringify({ type: 'message.received', data: { from: '+447700900007', text: 'YES' } }));
	expect(response.status).toBe(400);
	expect((await response.json()).fields).toHaveProperty(['data.id']);
});

test('a body that is not JSON answers 400', async () => {
	expect((await post('From=%2B447700900007&Body=YES')).status).toBe(400);
});

test('a server started without the secret refuses to run rather than accept everything', async () => {
	vi.stubEnv('SMS_WEBHOOK_SECRET', '');
	await expect(post(yesFromVendor('msg-12'))).rejects.toThrow('SMS_WEBHOOK_SECRET is not set');
});
