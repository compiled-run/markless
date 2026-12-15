import postgres, { type ISql } from 'postgres';
import { poolOptions } from '../../server/db.ts';

export function openOtherConnections(max: number) {
	const url = process.env.DATABASE_URL;
	if (!url) throw new Error('DATABASE_URL is not set; test/support/each-file.ts sets it');

	return postgres(url, { ...poolOptions, max, onnotice: false });
}

export async function backendPid(database: ISql): Promise<number> {
	const [row] = await database<{ pid: number }[]>`select pg_backend_pid() as pid`;
	return row.pid;
}

export async function waitUntilBlockedBy(database: ISql, waiterPid: number, holderPid: number) {
	for (;;) {
		const [row] = await database<{ blockers: number[] }[]>`
			select pg_blocking_pids(${waiterPid}::int) as blockers
		`;
		if (row.blockers.includes(holderPid)) return;
	}
}
