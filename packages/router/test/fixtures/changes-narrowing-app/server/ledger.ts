import addPayment from '../sql/add-payment.sql';
import endSessionSql from '../sql/end-session.sql';
import jobSql from '../sql/job.sql';
import ledgerForJob from '../sql/ledger-for-job.sql';
import renameJob from '../sql/rename-job.sql';
import sessionUserSql from '../sql/session-user.sql';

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
