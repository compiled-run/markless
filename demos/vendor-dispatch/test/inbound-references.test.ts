import { expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';

const missingId = 999_999;

test('a vendor phone must belong to a vendor', async () => {
	await expect(sql`
		insert into vendor_phones (phone, vendor_id)
		values ('+447700900001', ${missingId})
	`).rejects.toMatchObject({ code: '23503', constraint_name: 'vendor_phones_vendor_id_fkey' });
});

test('an SMS reply can only name a vendor and a job that exist', async () => {
	const receivedAt = testClock().now();
	await expect(sql`
		insert into sms_replies (message_id, from_phone, body, vendor_id, outcome, received_at)
		values ('msg-1', '+447700900001', 'YES', ${missingId}, 'confirmed', ${receivedAt})
	`).rejects.toMatchObject({ code: '23503', constraint_name: 'sms_replies_vendor_id_fkey' });
	await expect(sql`
		insert into sms_replies (message_id, from_phone, body, job_id, outcome, received_at)
		values ('msg-2', '+447700900001', 'YES', ${missingId}, 'confirmed', ${receivedAt})
	`).rejects.toMatchObject({ code: '23503', constraint_name: 'sms_replies_job_id_fkey' });
});

test('a raw work order can only be linked to a job that exists', async () => {
	await expect(sql`
		insert into work_orders_raw (source, external_id, payload, received_at, job_id)
		values ('portal', 'WO-1', '{}', ${testClock().now()}, ${missingId})
	`).rejects.toMatchObject({ code: '23503', constraint_name: 'work_orders_raw_job_id_fkey' });
});
