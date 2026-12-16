import * as v from 'valibot';
import {
	type AgentProposal,
	type AgentProposalList,
	AgentRunRecord,
	type AgentRunList,
	type AgentTaskList,
	agentFollowUp,
	dispatchAgent,
} from '../../lib/agent/runs.ts';
import type { Task } from '../../lib/tasks/tasks.ts';
import { sql } from '../db.ts';
import { getJob } from '../jobs/jobs.ts';

export const runsListed = 10;
export const proposalsListed = 100;
export const tasksListed = 100;

type RunRow = { eventId: number; recordedAt: Date; evidence: Record<string, unknown> };

export async function listAgentRuns(jobId: number): Promise<AgentRunList> {
	await getJob(jobId);
	const rows = await sql<RunRow[]>`
		select id as event_id, created_at as recorded_at, evidence
		from job_events
		where job_id = ${jobId}
			and kind = 'agent_decision'
			and evidence ? 'steps'
		order by id desc
		limit ${runsListed}
	`;
	const runs = rows.map((row) =>
		v.parse(AgentRunRecord, {
			eventId: row.eventId,
			recordedAt: row.recordedAt,
			...row.evidence,
		}),
	);
	return { runs };
}

export async function listAgentProposals(): Promise<AgentProposalList> {
	const proposals = await sql<AgentProposal[]>`
		select
			jobs.id as job_id,
			jobs.title,
			sites.name as site_name,
			quotes.id as quote_id,
			vendors.name as vendor_name,
			quotes.amount_cents,
			latest.evidence ->> 'reason' as reason,
			(latest.evidence ->> 'confidence')::float8 as confidence,
			latest.evidence ->> 'decidedBy' as decided_by,
			latest.created_at as proposed_at
		from jobs
		join sites on sites.id = jobs.site_id
		join quotes on quotes.id = jobs.proposed_quote_id
		join vendors on vendors.id = quotes.vendor_id
		cross join lateral (
			select job_events.evidence, job_events.created_at
			from job_events
			where job_events.job_id = jobs.id and job_events.kind = 'agent_decision'
			order by job_events.id desc
			limit 1
		) as latest
		where jobs.state = 'awaiting_approval'
		order by latest.created_at, jobs.id
		limit ${proposalsListed}
	`;
	return { proposals };
}

export async function listAgentTasks(): Promise<AgentTaskList> {
	return {
		pending: await agentTasksWithStatus('pending'),
		failed: await agentTasksWithStatus('failed'),
	};
}

async function agentTasksWithStatus(status: 'pending' | 'failed'): Promise<Task[]> {
	return await sql<Task[]>`
		select *
		from tasks
		where type in (${dispatchAgent}, ${agentFollowUp}) and status = ${status}
		order by run_at, id
		limit ${tasksListed}
	`;
}
