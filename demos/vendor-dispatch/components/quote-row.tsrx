import { formatDistance, formatMoney } from '../lib/format.ts';
import type { QuoteStatus } from '../lib/quotes.ts';

type QuoteRowProps = {
	readonly vendorName: string;
	readonly amountCents: number;
	readonly distanceKm: number;
	readonly status: QuoteStatus;
};

export default function QuoteRow({ vendorName, amountCents, distanceKm, status }: QuoteRowProps) @{
	<li class="quote">
		<style>
			.quote {
				display: grid;
				grid-template-columns: 1fr 7rem 6rem 7rem 11rem;
				gap: 12px;
				align-items: center;
				padding: 10px 0;
				border-bottom: 1px solid #e4e4e4;
			}
			.status[data-status='approved'] {
				color: #17663a;
			}
			.status[data-status='rejected'] {
				color: #a01818;
			}
		</style>
		<span>{vendorName}</span>
		<span>{formatMoney(amountCents)}</span>
		<span>{formatDistance(distanceKm)}</span>
		<span class="status" data-status={status}>{status}</span>
	</li>
}
