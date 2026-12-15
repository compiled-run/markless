import type { TestProject } from 'vitest/node';
import { startCluster } from './cluster.ts';
import { connectAdmin, dropLeftovers, ensureLedger } from './databases.ts';

declare module 'vitest' {
	interface ProvidedContext {
		postgres: { serverUrl: string; ownerPid: number };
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
		project.provide('postgres', { serverUrl, ownerPid: process.pid });
		return async () => {
			await admin.end();
			await cluster?.stop();
		};
	} catch (error) {
		await admin.end();
		await cluster?.stop();
		throw error;
	}
}
