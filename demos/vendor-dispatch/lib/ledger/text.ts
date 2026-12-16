import { formatMoney } from '../format.ts';
import type { LedgerKind } from './ledger.ts';

export const ledgerKindLabels = {
	invoice: 'Invoice',
	payment: 'Payment',
	refund: 'Refund',
} as const satisfies Record<LedgerKind, string>;

export function balanceText(balanceCents: number): string {
	if (balanceCents > 0) return `${formatMoney(balanceCents)} owing`;
	if (balanceCents < 0) return `${formatMoney(-balanceCents)} in credit`;
	return 'Nothing owing';
}
