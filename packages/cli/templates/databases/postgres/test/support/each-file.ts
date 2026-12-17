import { afterAll, beforeEach, inject } from 'vite-plus/test';
import { connectAdmin, createDatabase, dropDatabase } from './databases.ts';

const { serverUrl, template, ownerPid } = inject('postgres');
const admin = connectAdmin(serverUrl);
const database = await createDatabase(admin, template, ownerPid);
process.env.DATABASE_URL = `${serverUrl}/${database}`;
const { sql } = await import('#server/db.ts');

const tables = await sql<{ tablename: string }[]>`
	select tablename from pg_tables where schemaname = 'public' and tablename <> 'schema_migrations'
`;

beforeEach(async () => {
	await sql.begin(async (transaction) => {
		await transaction`set local session_replication_role = replica`;
		for (const { tablename } of tables)
			await transaction`delete from ${transaction(tablename)}`;
	});
});

afterAll(async () => {
	await sql.end({ timeout: 5 });
	await dropDatabase(admin, database);
	await admin.end();
});
