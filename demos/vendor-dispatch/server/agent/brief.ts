import type { Job } from '../../lib/jobs/jobs.ts';
import type { Site } from '../../lib/sites.ts';

export const instruction = [
	'You help a dispatcher choose a vendor for a maintenance job.',
	'Use the tools to read the quotes, the vendors and the job, then answer with one JSON object:',
	'{ "decision": "propose" | "need_more_quotes" | "escalate", "quoteId"?: number,',
	'  "reason": string, "confidence": number between 0 and 1 }.',
	'Propose only a pending quote from an eligible vendor; a person approves every proposal.',
	'Ask for more quotes when no eligible quote is good enough.',
	'Escalate when a person should look at the job before anyone is sent.',
].join('\n');

export function writeBrief(job: Job, site: Site): string {
	const lines = [
		`Job ${job.id}: ${job.title}`,
		`Trade: ${job.trade}`,
		`Site: ${site.name}`,
		`Priority: ${job.priority ?? 'not given'}`,
		`Description: ${job.description ?? 'not given'}`,
	];
	return lines.join('\n');
}
