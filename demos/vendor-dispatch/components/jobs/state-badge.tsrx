import { jobStateLabels } from '../../lib/jobs/states.ts';
import type { JobState } from '../../lib/jobs/jobs.ts';

export default function JobStateBadge({ state }: { readonly state: JobState }) @{
	<span class="badge" data-state={state}>
		<style>
			.badge {
				justify-self: start;
				padding: 2px 8px;
				border-radius: 999px;
				background: #eee;
				font-size: 0.85rem;
				white-space: nowrap;
			}
			.badge[data-state='awaiting_approval'] {
				background: #fdf0c8;
			}
			.badge[data-state='assigned'],
			.badge[data-state='in_progress'] {
				background: #dcecff;
			}
			.badge[data-state='completed'] {
				background: #dff3e1;
			}
			.badge[data-state='cancelled'] {
				background: #f3dede;
			}
		</style>

		{jobStateLabels[state]}
	</span>
}
