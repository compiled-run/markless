import { expect, test } from 'vite-plus/test';
import notes from '../api/notes.get.ts';
import { sql } from '#server/db.ts';

test('GET /api/notes lists the notes in the database', async () => {
	await sql`insert into notes (body) values ('Buy milk')`;
	const response = await notes();
	expect(response.status).toBe(200);
	expect(await response.json()).toEqual([{ id: expect.any(Number), body: 'Buy milk' }]);
});
