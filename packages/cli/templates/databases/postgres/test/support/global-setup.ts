import postgres from 'postgres';
import type { TestProject } from 'vite-plus/test/node';
import { testClock } from '#server/clock.ts';
import { migrate } from '#server/migrate.ts';
import { startServer } from './cluster.ts';
import {
	connectAdmin,
	createDatabase,
	dropDatabase,
	dropLeftovers,
	ensureLedger,
} from './databases.ts';

declare module 'vite-plus/test' {
	interface ProvidedContext {
		postgres: { serverUrl: string; template: string; ownerPid: number };
	}
}

export default async function setup(project: TestProject) {
	const server = await startServer();
	const { serverUrl } = server;
	const admin = connectAdmin(serverUrl);
	try {
		await ensureLedger(admin);
		const dropped = await dropLeftovers(admin);
		if (dropped.length > 0) {
			console.log(`Dropped test databases left by a crashed run: ${dropped.join(', ')}`);
		}
		const template = await createDatabase(admin, 'template0', process.pid);
		const templatePool = postgres(`${serverUrl}/${template}`, { max: 1, onnotice: false });
		await migrate(templatePool, testClock());
		await templatePool.end();
		const schema = await createDatabase(admin, template, process.pid);
		process.env.DATABASE_URL = `${serverUrl}/${schema}`;
		project.provide('postgres', { serverUrl, template, ownerPid: process.pid });
		return async () => {
			await dropDatabase(admin, schema);
			await dropDatabase(admin, template);
			await admin.end();
			await server.stop();
		};
	} catch (error) {
		await admin.end();
		await server.stop();
		throw error;
	}
}
