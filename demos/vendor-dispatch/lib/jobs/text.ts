import type { JobPriority } from './jobs.ts';
import type { AssignmentStatus } from '../quotes/quotes.ts';

export const priorityLabels = {
	emergency: 'Emergency',
	urgent: 'Urgent',
	routine: 'Routine',
	planned: 'Planned',
} as const satisfies Record<JobPriority, string>;

export function assignmentText(vendorName: string, status: AssignmentStatus): string {
	if (status === 'offered') return `Offered to ${vendorName}, waiting for their reply`;
	if (status === 'confirmed') return `${vendorName} confirmed the job`;
	return `${vendorName} declined the job`;
}
