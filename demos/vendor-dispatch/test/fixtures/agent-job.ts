import { agentFollowUp } from '../../lib/agent/runs.ts';
import type { AgentDeps } from '../../server/agent/converse.ts';
import { type Script, standInModel } from '../../server/agent/stand-in.ts';
import { dispatchTools } from '../../server/agent/tools/dispatch-tools.ts';
import type { Clock, TestClock } from '../../server/clock.ts';
import { createJob, moveJob } from '../../server/jobs/jobs.ts';
import { listTasks } from '../../server/tasks/queue.ts';
import { addQuote } from '../../server/quotes/quotes.ts';
import { createSite } from '../../server/sites.ts';
import { createVendor } from '../../server/vendors.ts';

const licensedUntil = new Date('2099-01-01T00:00:00Z');
const near = { lat: 52.49, lng: -1.9, serviceRadiusKm: 20, active: true };

export function standIn(clock: Clock, script?: Script): AgentDeps {
	return { model: standInModel(script), clock, tools: dispatchTools };
}

export async function pendingFollowUps() {
	const pending = await listTasks('pending');
	return pending.filter((task) => task.type === agentFollowUp);
}

export async function quotingJob(clock: TestClock) {
	const site = await createSite({ name: 'Depot', lat: 52.48, lng: -1.9 });
	const job = await createJob(
		{ siteId: site.id, trade: 'glazing', title: 'Cracked window', priority: 'urgent' },
		clock,
	);
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	return job.id;
}

export async function glazier(name: string) {
	return await createVendor({ name, ...near, trades: [{ trade: 'glazing', licensedUntil }] });
}

export async function unlicensedVendor(name: string) {
	return await createVendor({ name, ...near, trades: [] });
}

export async function quoteFrom(
	jobId: number,
	vendorId: number,
	amountCents: number,
	clock: TestClock,
) {
	return await addQuote(jobId, { vendorId, amountCents }, clock);
}

export async function jobWithThreeQuotes(clock: TestClock) {
	const jobId = await quotingJob(clock);
	const cheapUnlicensed = await unlicensedVendor('Cheap');
	const clearView = await glazier('Clear view');
	const pane = await glazier('Pane');
	const ineligible = await quoteFrom(jobId, cheapUnlicensed.id, 10_000, clock);
	const cheapest = await quoteFrom(jobId, clearView.id, 20_000, clock);
	const dearer = await quoteFrom(jobId, pane.id, 30_000, clock);
	return { jobId, ineligible, cheapest, dearer, clearView, pane };
}
