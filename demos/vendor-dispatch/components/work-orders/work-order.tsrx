import { computed } from '@markless/core';
import { Link } from '@markless/router';
import { formatTime } from '../../lib/format.ts';
import { mappingProblems, mappingStatusLabels } from '../../lib/work-orders/text.ts';
import type { MappingError, WorkOrderStatus } from '../../lib/work-orders/work-orders.ts';

type WorkOrderRowProps = {
	readonly id: number;
	readonly source: string;
	readonly externalId: string;
	readonly status: WorkOrderStatus;
	readonly receivedAt: Date;
	readonly mappingError: readonly MappingError[] | null;
	readonly jobId: number | null;
};

export default function WorkOrderRow({
	id,
	source,
	externalId,
	status,
	receivedAt,
	mappingError,
	jobId,
}: WorkOrderRowProps) @{
	const problems = computed(() => mappingProblems(mappingError));

	<li class="order">
		<style>
			.order {
				padding: 12px 0;
				border-bottom: 1px solid #d0d0d0;
			}
			.facts {
				display: flex;
				flex-wrap: wrap;
				gap: 4px 16px;
				margin: 0;
				color: #444;
			}
			.problem {
				margin: 4px 0;
				color: #a01818;
			}
		</style>
		<strong>
			{source} {externalId}
		</strong>
		<p class="facts">
			<span>Received {formatTime(receivedAt)}</span>
			<span>{mappingStatusLabels[status]}</span>
			@if (jobId !== null) {
				<Link href="/jobs/[id]" params={{ id: String(jobId) }}>
					Job {jobId}
				</Link>
			}
		</p>
		@if (problems !== '') {
			<p class="problem">{problems}</p>
		}
		@try {
			<form
				method="post"
				action={`/api/work-orders/${id}/remap`}
				hidden={status === 'mapped'}
			>
				<button type="submit" aria-label={`Remap work order ${source} ${externalId}`}>
					Remap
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
	</li>
}
