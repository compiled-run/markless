import { join } from 'node:path';
import postgres from 'postgres';
import type { TestProject } from 'vitest/node';
import { testClock } from '../../server/clock.ts';
import { migrate } from '../../server/migrate.ts';
import { startCluster } from './cluster.ts';
import { connectAdmin, createDatabase, dropDatabase, dropLeftovers, ensureLedger } from './databases.ts';

declare module 'vitest' {
	interface ProvidedContext {
		postgres: { serverUrl: string; template: string; ownerPid: number };
	}
}

export default async function setup(project: TestProject) {
	const cluster = process.env.TEST_POSTGRES_URL ? undefined : await startCluster();
	const serverUrl = process.env.TEST_POSTGRES_URL ?? cluster!.serverUrl;
	const admin = connectAdmin(serverUrl);
	try {
		await ensureLedger(admin);
		const dropped = await dropLeftovers(admin);
		if (dropped.length > 0) console.log(`Dropped test databases left by a crashed run: ${dropped.join(', ')}`);
		const template = await createDatabase(admin, 'template0', process.pid);
		const templatePool = postgres(`${serverUrl}/${template}`, { max: 1, onnotice: false });
		await templatePool.file(join(import.meta.dirname, '..', 'fixtures', 'jobs-until-merged.sql'));
		await migrate(templatePool, testClock());
		await templatePool.end();
		project.provide('postgres', { serverUrl, template, ownerPid: process.pid });
		return async () => {
			await dropDatabase(admin, template);
			await admin.end();
			await cluster?.stop();
		};
	} catch (error) {
		await admin.end();
		await cluster?.stop();
		throw error;
	}
}
