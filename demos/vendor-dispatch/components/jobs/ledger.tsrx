import { formatMoney, formatTime } from '../../lib/format.ts';
import type { LedgerEntry } from '../../lib/ledger/ledger.ts';
import { balanceText, ledgerKindLabels } from '../../lib/ledger/text.ts';

type JobLedgerProps = {
	readonly jobId: number;
	readonly entries: readonly LedgerEntry[];
	readonly balanceCents: number;
};

export default function JobLedger({ jobId, entries, balanceCents }: JobLedgerProps) @{
	<section class="ledger">
		<style>
			.ledger table {
				width: 100%;
				border-collapse: collapse;
			}
			.ledger th,
			.ledger td {
				padding: 6px 8px 6px 0;
				border-bottom: 1px solid #d0d0d0;
				text-align: left;
			}
			.balance {
				font-weight: 600;
			}
			.record {
				display: flex;
				flex-wrap: wrap;
				gap: 8px 12px;
				align-items: end;
				margin-top: 16px;
			}
			.field {
				display: grid;
				gap: 4px;
			}
			.problem {
				color: #a01818;
			}
		</style>

		<h2>Ledger</h2>
		<p class="balance">{balanceText(balanceCents)}</p>
		<table>
			<thead>
				<tr>
					<th scope="col">When</th>
					<th scope="col">Entry</th>
					<th scope="col">Amount</th>
					<th scope="col">Memo</th>
				</tr>
			</thead>
			<tbody>
				@for (const entry of entries; key entry.id) {
					<tr>
						<td>{formatTime(entry.createdAt)}</td>
						<td>{ledgerKindLabels[entry.kind]}</td>
						<td>{formatMoney(entry.amountCents)}</td>
						<td>{entry.memo ?? ''}</td>
					</tr>
				} @empty {
					<tr>
						<td colspan={4}>Nothing recorded yet.</td>
					</tr>
				}
			</tbody>
		</table>
		@try {
			<form class="record" method="post" action={`/api/jobs/${jobId}/invoices`}>
				<label class="field">
					Amount in pounds
					<input name="amount" inputmode="decimal" required />
				</label>
				<label class="field">
					Memo
					<input name="memo" />
				</label>
				<button type="submit">Record invoice</button>
				<button type="submit" formaction={`/api/jobs/${jobId}/payments`}>
					Record payment
				</button>
				<button type="submit" formaction={`/api/jobs/${jobId}/refunds`}>
					Record refund
				</button>
			</form>
		} @catch (error, reset) {
			<p class="problem">
				{error.message}
				<button type="button" onClick={reset}>
					Dismiss
				</button>
			</p>
		}
	</section>
}
