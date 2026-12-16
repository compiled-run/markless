import * as v from 'valibot';
import type { QuoteForAgent } from '../../../lib/agent/tools.ts';
import type { Clock } from '../../clock.ts';
import { sql } from '../../db.ts';
import { lockJob } from '../../jobs/jobs.ts';
import { type QuoteCandidate, quoteCandidates } from '../../vendors.ts';
import { invalidInput, NoInput, noParameters, type Tool, type ToolOutcome } from './tool.ts';

export const listQuotes: Tool = {
	name: 'list_quotes',
	description:
		"Lists the job's pending quotes, cheapest eligible first, " +
		'with whether each vendor is eligible and why not',
	parameters: noParameters,
	run,
};

async function run(jobId: number, input: unknown, clock: Clock): Promise<ToolOutcome> {
	const read = v.safeParse(NoInput, input);
	if (!read.success) return invalidInput(read.issues);

	const candidates = await sql.begin(async (transaction) => {
		await lockJob(transaction, jobId);
		return await quoteCandidates(jobId, clock, transaction);
	});
	return { ok: true, output: candidates.map(forAgent) };
}

function forAgent(candidate: QuoteCandidate): QuoteForAgent {
	return {
		quoteId: candidate.quoteId,
		vendorId: candidate.vendorId,
		vendorName: candidate.vendorName,
		amountCents: candidate.amountCents,
		distanceKm: candidate.distanceKm,
		eligible: candidate.disqualifiedBecause === null,
		ineligibleBecause: candidate.disqualifiedBecause,
	};
}
