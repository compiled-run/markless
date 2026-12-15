import * as v from 'valibot';
import { Actor, Id, IdText, Timestamp } from './fields.ts';
import { Assignment, QuoteOffer } from './quotes.ts';
import { Site } from './sites.ts';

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

const Text = (message: string) => v.pipe(v.string(message), v.trim(), v.nonEmpty(message));

export const CreateJobRequest = v.object({
	siteId: Id,
	trade: Text('Enter a trade'),
	title: Text('Enter a title'),
});

export const TransitionRequest = v.object({
	to: v.picklist(jobStates, 'Choose a job state'),
	actor: Actor,
});

export const ListJobsQuery = v.object({
	state: v.optional(v.picklist(jobStates, 'Choose a job state')),
	trade: v.optional(Text('Enter a trade')),
	siteId: v.optional(IdText),
	after: v.optional(IdText),
	limit: v.optional(
		v.pipe(
			v.string(),
			v.regex(/^\d+$/, 'Enter a whole number'),
			v.transform(Number),
			v.minValue(1),
			v.maxValue(100),
		),
		'20',
	),
});

export const Job = v.object({
	id: v.number(),
	siteId: v.number(),
	trade: v.string(),
	title: v.string(),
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
	nextAfter: v.nullable(v.number()),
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

export const JobDetail = v.object({
	job: Job,
	site: Site,
	quotes: v.array(QuoteOffer),
	events: v.array(JobEvent),
	assignment: v.nullable(Assignment),
});

export type NewJob = v.InferOutput<typeof CreateJobRequest>;
export type JobFilters = v.InferOutput<typeof ListJobsQuery>;
export type Job = v.InferOutput<typeof Job>;
export type JobSummary = v.InferOutput<typeof JobSummary>;
export type JobList = v.InferOutput<typeof JobList>;
export type JobEvent = v.InferOutput<typeof JobEvent>;
export type JobDetail = v.InferOutput<typeof JobDetail>;
