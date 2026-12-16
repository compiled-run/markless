import type { ISql, TransactionSql } from 'postgres';
import { stateInWords } from '../lib/job-states.ts';
import type { Job, JobFilters, JobList, JobState, JobSummary, NewJob } from '../lib/jobs.ts';
import type { Trade } from '../lib/trades.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import { ConflictError, NotFoundError, violates } from './errors.ts';
import { appendEvent, type Evidence } from './events.ts';
import insertJob from './jobs/create-job.sql';
import selectJob from './jobs/get-job.sql';
import selectJobs from './jobs/list-jobs.sql';
import updateJobState from './jobs/move-job.sql';
import { pageOf } from './paging.ts';

type JobRow = (typeof insertJob)['~reylo']['element'];
type JobSummaryRow = (typeof selectJobs)['~reylo']['element'];

export type Mover = 'person' | 'agent' | 'approval' | 'rejection' | 'vendor';

export const transitions = {
	new: { quoting: 'person', cancelled: 'person' },
	quoting: { awaiting_approval: 'agent', cancelled: 'person' },
	awaiting_approval: { assigned: 'approval', quoting: 'rejection', cancelled: 'person' },
	assigned: { in_progress: 'vendor', quoting: 'vendor', cancelled: 'person' },
	in_progress: { completed: 'person' },
	completed: {},
	cancelled: {},
} as const satisfies Record<JobState, Partial<Record<JobState, Mover>>>;

export type Next<State extends JobState> = keyof (typeof transitions)[State] & JobState;

const howToMove = {
	agent: 'Run the agent, which proposes a quote',
	approval: 'Approve a quote to assign the job',
	rejection: 'Reject the proposed quote to reopen quoting',
	vendor: "The vendor's SMS reply moves the job on",
} as const satisfies Record<Exclude<Mover, 'person'>, string>;

export async function createJob(
	job: NewJob,
	clock: Clock,
	database: ISql = sql,
): Promise<Job<'new'>> {
	try {
		const created = await insertJob.run(database, {
			siteId: job.siteId,
			trade: job.trade,
			title: job.title,
			description: job.description,
			priority: job.priority,
			now: clock.now().toISOString(),
		});
		return jobFromRow(created) as Job<'new'>;
	} catch (error) {
		if (violates(error, 'jobs_site_id_fkey')) throw new NotFoundError(`No site ${job.siteId}`);
		throw error;
	}
}

export async function listJobs(filters: JobFilters): Promise<JobList> {
	const rows = await selectJobs.run(sql, {
		before: filters.before,
		state: filters.state,
		trade: filters.trade,
		siteId: filters.siteId,
		limit: filters.limit + 1,
	});
	const jobs: JobSummary[] = rows.map(jobSummaryFromRow);
	const page = pageOf(jobs, filters.limit);
	return { jobs: page.rows, nextBefore: page.next };
}

export async function getJob(id: number, database: ISql = sql): Promise<Job> {
	const job = await selectJob.run(database, { id });
	if (!job) throw new NotFoundError(`No job ${id}`);
	const { trade, createdAt, updatedAt } = job;
	return {
		...job,
		trade: trade as Trade,
		createdAt: new Date(createdAt),
		updatedAt: new Date(updatedAt),
	};
}

export function jobFromRow(row: JobRow): Job {
	return {
		id: Number(row.id),
		siteId: Number(row.site_id),
		trade: row.trade as Trade,
		title: row.title,
		description: row.description,
		priority: row.priority,
		state: row.state,
		proposedQuoteId: row.proposed_quote_id === null ? null : Number(row.proposed_quote_id),
		createdAt: new Date(row.created_at),
		updatedAt: new Date(row.updated_at),
	};
}

function jobSummaryFromRow(row: JobSummaryRow): JobSummary {
	return { ...jobFromRow(row), siteName: row.site_name };
}

export async function lockJob(transaction: TransactionSql, id: number): Promise<Job> {
	const [job] = await transaction<Job[]>`
		select *
		from jobs
		where id = ${id}
		for update
	`;
	if (!job) throw new NotFoundError(`No job ${id}`);
	return job;
}

export async function moveJob(id: number, to: JobState, actor: string, clock: Clock): Promise<Job> {
	const job = await getJob(id);
	if (!isDirectMove(job, to)) throw new ConflictError(refusal(job, to));
	return await sql.begin((transaction) => transition(transaction, job, to, actor, clock));
}

export async function transition<State extends JobState, To extends Next<State>>(
	transaction: TransactionSql,
	job: Job<State>,
	to: To,
	actor: string,
	clock: Clock,
	evidence: Evidence = {},
): Promise<Job<To>> {
	const row = await updateJobState.run(transaction, {
		id: job.id,
		from: job.state,
		to,
		now: clock.now().toISOString(),
	});
	if (!row) throw new ConflictError(`Job ${job.id} is no longer ${stateInWords(job.state)}`);
	const moved = jobFromRow(row) as Job<To>;

	const event = {
		jobId: job.id,
		kind: 'transition',
		fromState: job.state,
		toState: to,
		actor,
		evidence,
	} as const;
	await appendEvent(transaction, event, clock);
	return moved;
}

export function hasState<State extends JobState>(job: Job, state: State): job is Job<State> {
	return job.state === state;
}

function isDirectMove<State extends JobState>(job: Job<State>, to: JobState): to is Next<State> {
	return moverOf(job.state, to) === 'person';
}

function refusal(job: Job, to: JobState): string {
	const from = stateInWords(job.state);
	const into = stateInWords(to);
	const mover = moverOf(job.state, to);
	if (mover === undefined || mover === 'person') {
		return `Job ${job.id} is ${from} and cannot become ${into}`;
	}
	return `Job ${job.id} cannot be moved to ${into} directly. ${howToMove[mover]}.`;
}

function moverOf(from: JobState, to: JobState): Mover | undefined {
	const moves: Partial<Record<JobState, Mover>> = transitions[from];
	return moves[to];
}
