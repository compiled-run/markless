import type { NewJob } from '../../lib/jobs/jobs.ts';
import type { SmsReply } from '../../lib/sms.ts';
import { agentTaskHandlers } from '../agent/task-handlers.ts';
import { standInModel } from '../agent/stand-in.ts';
import { approveQuote } from '../quotes/approvals.ts';
import type { Clock } from '../clock.ts';
import { createJob, getJob, moveJob } from '../jobs/jobs.ts';
import { runNext } from '../tasks/queue.ts';
import { addQuote } from '../quotes/quotes.ts';
import { type SeededVendors, seedPhones } from './vendors.ts';
import { createSite } from '../sites.ts';
import { receiveSmsReply } from '../sms/replies.ts';
import type { Vendor } from '../vendors.ts';

export type SeededJobs = { inProgressJobId: number; completedJobId: number };

type Quotes = [Vendor, number][];

const actor = 'user:seed';

const agentOnly = agentTaskHandlers(standInModel());

export async function seedJobs(vendors: SeededVendors, clock: Clock): Promise<SeededJobs> {
	const { flowRight, pipeline, brightSparks, lapsed } = vendors;
	const warehouse = await createSite({ name: 'Riverside warehouse', lat: 51.5033, lng: -0.0196 });
	const office = await createSite({ name: 'Old Street office', lat: 51.5257, lng: -0.0877 });
	const school = await createSite({ name: 'Hillside school', lat: 51.4613, lng: -0.1156 });

	const gutter: NewJob = {
		siteId: school.id,
		trade: 'roofing',
		title: 'Gutter blocked above the hall',
	};
	await createJob(gutter, clock);

	const tap: NewJob = {
		siteId: office.id,
		trade: 'plumbing',
		title: 'Dripping tap in the kitchen',
	};
	await quotingJob(tap, [[flowRight, 9_500]], clock);

	const lights: NewJob = {
		siteId: warehouse.id,
		trade: 'electrical',
		title: 'Loading bay lights flicker',
	};
	const lightsQuotes: Quotes = [
		[lapsed, 18_000],
		[brightSparks, 24_000],
	];
	await quotingJob(lights, lightsQuotes, clock);
	await runNext(agentOnly, clock);

	const plumbingQuotes: Quotes = [
		[flowRight, 31_000],
		[pipeline, 27_500],
	];
	const leak: NewJob = { siteId: warehouse.id, trade: 'plumbing', title: 'Leak under the sinks' };
	const inProgress = await assignedJob(leak, plumbingQuotes, clock);
	await pipelineReplies('seed-sms-1', 'YES', clock);

	const valve: NewJob = {
		siteId: warehouse.id,
		trade: 'plumbing',
		title: 'Radiator valve replaced',
	};
	const completed = await assignedJob(valve, plumbingQuotes, clock);
	await pipelineReplies('seed-sms-2', 'YES', clock);
	await moveJob(completed, 'completed', actor, clock);

	const shower: NewJob = { siteId: office.id, trade: 'plumbing', title: 'Shower runs cold' };
	await assignedJob(shower, plumbingQuotes, clock);
	await pipelineReplies('seed-sms-3', 'NO', clock);

	const boiler: NewJob = {
		siteId: warehouse.id,
		trade: 'plumbing',
		title: 'Boiler pressure keeps dropping',
	};
	await assignedJob(boiler, plumbingQuotes, clock);

	const socket: NewJob = {
		siteId: office.id,
		trade: 'electrical',
		title: 'Socket sparks when used',
	};
	const cancelled = await createJob(socket, clock);
	await moveJob(cancelled.id, 'cancelled', actor, clock);

	return { inProgressJobId: inProgress, completedJobId: completed };
}

async function quotingJob(job: NewJob, quotes: Quotes, clock: Clock): Promise<number> {
	const created = await createJob(job, clock);
	await moveJob(created.id, 'quoting', actor, clock);
	for (const [vendor, amountCents] of quotes) {
		await addQuote(created.id, { vendorId: vendor.id, amountCents }, clock);
	}
	return created.id;
}

async function assignedJob(job: NewJob, quotes: Quotes, clock: Clock): Promise<number> {
	const jobId = await quotingJob(job, quotes, clock);
	await runNext(agentOnly, clock);
	const { proposedQuoteId } = await getJob(jobId);
	if (proposedQuoteId === null) {
		throw new Error(`The seed expected the agent to propose a quote for ${job.title}`);
	}
	await approveQuote(proposedQuoteId, actor, clock);
	return jobId;
}

async function pipelineReplies(messageId: string, text: string, clock: Clock): Promise<void> {
	const reply: SmsReply = {
		type: 'message.received',
		data: { id: messageId, from: seedPhones.pipeline, text },
	};
	await receiveSmsReply(reply, clock);
}
