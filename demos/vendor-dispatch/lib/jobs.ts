export const jobStates = [
	'new',
	'quoting',
	'awaiting_approval',
	'assigned',
	'in_progress',
	'completed',
	'cancelled',
] as const;

export type JobState = (typeof jobStates)[number];
