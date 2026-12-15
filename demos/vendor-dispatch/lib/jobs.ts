import * as v from 'valibot';
import { Actor, Id, IdText, PageSize, Timestamp } from './fields.ts';
import { Assignment, QuoteOffer } from './quotes.ts';
import { Site } from './sites.ts';
import { Trade, trades } from './trades.ts';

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

export const jobPriorities = ['emergency', 'urgent', 'routine', 'planned'] as const;

export type JobPriority = (typeof jobPriorities)[number];

const Text = (message: string) => v.pipe(v.string(message), v.trim(), v.nonEmpty(message));

export const CreateJobRequest = v.object({
	siteId: Id,
	trade: Trade,
	title: Text('Enter a title'),
	description: v.optional(Text('Enter a description or leave it out')),
	priority: v.optional(v.picklist(jobPriorities, `Choose one of ${jobPriorities.join(', ')}`)),
});

export const TransitionRequest = v.object({
	to: v.picklist(jobStates, 'Choose a job state'),
	actor: Actor,
});

export const ListJobsQuery = v.object({
	state: v.optional(v.picklist(jobStates, 'Choose a job state')),
	trade: v.optional(Trade),
	siteId: v.optional(IdText),
	before: v.optional(IdText),
	limit: PageSize(20, 100),
});

export const ListEventsQuery = v.object({
	before: v.optional(IdText),
	limit: PageSize(50, 200),
});

export const Job = v.object({
	id: v.number(),
	siteId: v.number(),
	trade: v.picklist(trades),
	title: v.string(),
	description: v.nullable(v.string()),
	priority: v.nullable(v.picklist(jobPriorities)),
	state: v.picklist(jobStates),
	createdAt: Timestamp,
	updatedAt: Timestamp,
});

export const JobSummary = v.object({
	...Job.entries,
	siteName: v.string(),
});

export const JobList = v.object({
	jobs: v.array(JobSummary),
	nextBefore: v.nullable(v.number()),
});

export const JobEvent = v.object({
	id: v.number(),
	jobId: v.number(),
	kind: v.picklist(['transition', 'agent_decision', 'note']),
	fromState: v.nullable(v.picklist(jobStates)),
	toState: v.nullable(v.picklist(jobStates)),
	actor: v.string(),
	evidence: v.record(v.string(), v.unknown()),
	createdAt: Timestamp,
});

export const EventPage = v.object({
	events: v.array(JobEvent),
	nextBefore: v.nullable(v.number()),
});

export const JobDetail = v.object({
	job: Job,
	site: Site,
	quotes: v.array(QuoteOffer),
	events: v.array(JobEvent),
	olderEventsBefore: v.nullable(v.number()),
	assignment: v.nullable(Assignment),
});

export type NewJob = v.InferOutput<typeof CreateJobRequest>;
export type JobFilters = v.InferOutput<typeof ListJobsQuery>;
export type EventCursor = v.InferOutput<typeof ListEventsQuery>;
export type Job<State extends JobState = JobState> = Omit<v.InferOutput<typeof Job>, 'state'> & {
	state: State;
};
export type JobSummary = v.InferOutput<typeof JobSummary>;
export type JobList = v.InferOutput<typeof JobList>;
export type JobEvent = v.InferOutput<typeof JobEvent>;
export type EventPage = v.InferOutput<typeof EventPage>;
export type JobDetail = v.InferOutput<typeof JobDetail>;
