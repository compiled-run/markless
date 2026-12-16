import * as v from 'valibot';
import type { JobForAgent } from '../../../lib/agent/tools.ts';
import { getJob } from '../../jobs/jobs.ts';
import { getSite } from '../../sites.ts';
import { invalidInput, NoInput, noParameters, type Tool, type ToolOutcome } from './tool.ts';

export const jobDetails: Tool = {
	name: 'job_details',
	description: "The job's title, trade, description, priority, state and site",
	parameters: noParameters,
	run,
};

async function run(jobId: number, input: unknown): Promise<ToolOutcome> {
	const read = v.safeParse(NoInput, input);
	if (!read.success) return invalidInput(read.issues);

	const job = await getJob(jobId);
	const site = await getSite(job.siteId);
	const details: JobForAgent = {
		title: job.title,
		trade: job.trade,
		description: job.description,
		priority: job.priority,
		state: job.state,
		siteName: site.name,
	};
	return { ok: true, output: details };
}
