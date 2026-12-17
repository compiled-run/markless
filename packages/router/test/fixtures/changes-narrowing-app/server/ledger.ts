import addPayment from '../sql/add-payment.sql';
import addTip from '../sql/add-tip.sql';
import endSessionSql from '../sql/end-session.sql';
import jobSql from '../sql/job.sql';
import ledgerForJob from '../sql/ledger-for-job.sql';
import ownerSql from '../sql/owner.sql';
import renameJob from '../sql/rename-job.sql';
import sessionUserSql from '../sql/session-user.sql';
import setOwnerSql from '../sql/set-owner.sql';
import tallySql from '../sql/tally.sql';

export function tally(): number {
	return (tallySql() as Array<{ n: number }>)[0]?.n ?? 0;
}

export function owner(id: string): string {
	return (ownerSql({ jobId: Number(id) }) as Array<{ name: string }>)[0]?.name ?? 'nobody';
}

export function setOwner(id: string, name: string): void {
	setOwnerSql({ jobId: Number(id), name });
}

// The database retitles the job too (a trigger), which the stand-in tool cannot see.
export function tip(id: string, cents: number): void {
	addTip({ jobId: Number(id), cents });
}

export function job(id: string): { title: string; total: number } {
	const [row] = jobSql({ id: Number(id) }) as Array<{ title: string }>;
	const entries = ledgerForJob({ jobId: Number(id) }) as Array<{ cents: number }>;
	return { title: row?.title ?? 'none', total: entries.reduce((sum, entry) => sum + entry.cents, 0) };
}

export function pay(id: string, cents: number): void {
	addPayment({ jobId: Number(id), cents });
}

export function rename(id: string, title: string): void {
	renameJob({ id: Number(id), title });
}

export function sessionUser(token: string | undefined): string | undefined {
	if (!token) return undefined;
	return (sessionUserSql({ token }) as Array<{ user: string }>)[0]?.user;
}

export function endSession(token: string | undefined): void {
	if (token) endSessionSql({ token });
}
