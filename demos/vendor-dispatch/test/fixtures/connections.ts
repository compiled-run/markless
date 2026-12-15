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

export async function waitForLockWaiters(database: ISql, count: number) {
	for (;;) {
		const [row] = await database<{ waiting: number }[]>`
			select count(*)::int as waiting
			from pg_stat_activity
			where datname = current_database() and wait_event_type = 'Lock'
		`;
		if (row.waiting >= count) return;
	}
}

export async function waitUntilBlockedBy(database: ISql, waiterPid: number, holderPid: number) {
	for (;;) {
		const [row] = await database<{ blockers: number[] }[]>`
			select pg_blocking_pids(${waiterPid}::int) as blockers
		`;
		if (row.blockers.includes(holderPid)) return;
	}
}
