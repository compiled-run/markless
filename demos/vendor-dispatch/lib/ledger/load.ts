import * as v from 'valibot';
import { trackCheck } from '../checks-out.ts';
import { IdText } from '../fields.ts';
import { Balance, type LedgerEntry, LedgerEntryList } from './ledger.ts';
import { getJson } from '../read-json.ts';

export type JobLedger = {
	readonly entries: LedgerEntry[];
	readonly balanceCents: number;
};

export async function loadLedger(id: string, signal: AbortSignal): Promise<JobLedger> {
	const jobId = v.parse(IdText, id);
	if (import.meta.env.SSR) {
		const { listEntries } = await import('../../server/ledger/ledger.ts');
		const { balance } = await import('../../server/ledger/balance.ts');
		const { plainly } = await import('../../server/errors.ts');
		const [entries, balanceCents] = await plainly(() =>
			Promise.all([listEntries(jobId), balance(jobId)]),
		);
		return { entries, balanceCents };
	}
	const [entries, owed] = await trackCheck(
		'ledger',
		Promise.all([
			getJson(`/api/jobs/${jobId}/ledger`, LedgerEntryList, signal),
			getJson(`/api/jobs/${jobId}/balance`, Balance, signal),
		]),
	);
	return { entries, balanceCents: owed.balanceCents };
}
