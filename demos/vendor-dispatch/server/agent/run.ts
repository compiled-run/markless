import { getJob, hasState } from '../jobs/jobs.ts';
import { getSite } from '../sites.ts';
import { type AgentDeps, converse } from './converse.ts';
import { type Settled, settle } from './settle.ts';

export type AgentOutcome = Exclude<Settled, { kind: 'quotes changed' }>;

export async function runDispatchAgent(jobId: number, deps: AgentDeps): Promise<AgentOutcome> {
	for (let restarts = 0; ; restarts += 1) {
		const job = await getJob(jobId);
		if (!hasState(job, 'quoting')) return { kind: 'not quoting', state: job.state };

		const site = await getSite(job.siteId);
		const startedAt = deps.clock.now();
		const conversed = await converse(job, site, deps);

		const attempt = { model: deps.model.name, restarts, startedAt };
		const settled = await settle(jobId, conversed, attempt, deps.clock);
		if (settled.kind !== 'quotes changed') return settled;
	}
}
