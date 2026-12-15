import type { JobState } from './jobs.ts';

export const jobStateLabels = {
	new: 'New',
	quoting: 'Quoting',
	awaiting_approval: 'Awaiting approval',
	assigned: 'Assigned',
	in_progress: 'In progress',
	completed: 'Completed',
	cancelled: 'Cancelled',
} as const satisfies Record<JobState, string>;

export function stateInWords(state: JobState): string {
	return jobStateLabels[state].toLowerCase();
}
