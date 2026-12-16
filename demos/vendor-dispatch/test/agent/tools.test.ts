import { expect, test } from 'vitest';
import { runAgent } from '../../server/agent/agent.ts';
import { jobDetails } from '../../server/agent/tools/job-details.ts';
import { jobTimeline } from '../../server/agent/tools/job-timeline.ts';
import { listQuotes } from '../../server/agent/tools/list-quotes.ts';
import { vendorHistory } from '../../server/agent/tools/vendor-history.ts';
import { approveQuote } from '../../server/quotes/approvals.ts';
import { type TestClock, testClock } from '../../server/clock.ts';
import { moveJob } from '../../server/jobs/jobs.ts';
import { receiveSmsReply } from '../../server/sms/replies.ts';
import { addVendorPhone } from '../../server/vendors.ts';
import { glazier, jobWithThreeQuotes, quoteFrom, quotingJob } from '../fixtures/agent-job.ts';

const phone = '+447700900301';

test('list_quotes gives pending quotes, cheapest eligible first, and why a vendor is not', async () => {
	const clock = testClock();
	const { jobId, ineligible, cheapest, dearer } = await jobWithThreeQuotes(clock);

	const listed = await listQuotes.run(jobId, {}, clock);

	expect(listed).toEqual({
		ok: true,
		output: [
			expect.objectContaining({
				quoteId: cheapest.id,
				eligible: true,
				ineligibleBecause: null,
			}),
			expect.objectContaining({ quoteId: dearer.id, eligible: true }),
			expect.objectContaining({
				quoteId: ineligible.id,
				eligible: false,
				ineligibleBecause: 'vendor does not do glazing',
			}),
		],
	});
});

test('a tool given input it does not take answers with an error result', async () => {
	const clock = testClock();
	const { jobId } = await jobWithThreeQuotes(clock);

	expect(await listQuotes.run(jobId, { everything: true }, clock)).toEqual({
		ok: false,
		error: 'Invalid input: This tool takes no input: send {}',
	});
	expect(await vendorHistory.run(jobId, { vendorId: 'the cheap one' }, clock)).toEqual({
		ok: false,
		error: 'Invalid input: Enter an id',
	});
	expect(await vendorHistory.run(jobId, { vendorId: 999_999 }, clock)).toEqual({
		ok: false,
		error: 'No vendor 999999',
	});
});

test('vendor_history counts completed jobs, declined offers and late confirmations', async () => {
	const clock = testClock();
	const vendor = await glazier('Clear view');
	await addVendorPhone(vendor.id, phone);

	const lateJob = await offerJob(vendor.id, clock);
	clock.advance(2);
	await reply('sms-late', 'YES', clock);
	await moveJob(lateJob, 'completed', 'user:ada', clock);

	await offerJob(vendor.id, clock);
	await reply('sms-no', 'NO', clock);

	await offerJob(vendor.id, clock);
	await reply('sms-yes', 'YES', clock);

	expect(await vendorHistory.run(0, { vendorId: vendor.id }, clock)).toEqual({
		ok: true,
		output: {
			vendorId: vendor.id,
			vendorName: 'Clear view',
			jobsCompleted: 1,
			declines: 1,
			lateConfirmations: 1,
		},
	});
});

test('job_details and job_timeline read the job the run is for', async () => {
	const clock = testClock();
	const { jobId } = await jobWithThreeQuotes(clock);

	expect(await jobDetails.run(jobId, {}, clock)).toEqual({
		ok: true,
		output: {
			title: 'Cracked window',
			trade: 'glazing',
			description: null,
			priority: 'urgent',
			state: 'quoting',
			siteName: 'Depot',
		},
	});
	expect(await jobTimeline.run(jobId, {}, clock)).toEqual({
		ok: true,
		output: [
			{
				at: clock.now(),
				kind: 'transition',
				fromState: 'new',
				toState: 'quoting',
				actor: 'user:ada',
			},
		],
	});
});

async function offerJob(vendorId: number, clock: TestClock): Promise<number> {
	const jobId = await quotingJob(clock);
	const quote = await quoteFrom(jobId, vendorId, 10_000, clock);
	await runAgent(jobId, clock);
	await approveQuote(quote.id, 'user:bo', clock);
	return jobId;
}

async function reply(id: string, text: string, clock: TestClock) {
	await receiveSmsReply({ type: 'message.received', data: { id, from: phone, text } }, clock);
}
