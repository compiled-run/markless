import { computed, state } from '@markless/core';
import { Link, type PageProps } from '@markless/router';
import JobHeading from '../../components/job-heading.tsrx';
import JobLedger from '../../components/job-ledger.tsrx';
import JobTimeline from '../../components/job-timeline.tsrx';
import LoadProblem from '../../components/load-problem.tsrx';
import QuoteList from '../../components/quote-list.tsrx';
import RunAgent from '../../components/run-agent.tsrx';
import type { JobDetail } from '../../lib/jobs.ts';
import { loadJobDetail } from '../../lib/load-job-detail.ts';
import { loadLedger } from '../../lib/load-ledger.ts';

export default function JobPage({ params }: PageProps<{ id: string }>) @{
	let polls = state(0);

	const detail = computed(async ({ signal }) => {
		polls;
		return await loadJobDetail(params.id, signal);
	});
	const ledger = computed(async ({ signal }) => {
		polls;
		return await loadLedger(params.id, signal);
	});

	<main
		class="page"
		attach={() => {
			const timer = setInterval(() => {
				if (!document.hidden) polls++;
			}, 3000);
			return () => clearInterval(timer);
		}}
		onIdle={() => {}}
	>
		<Link href="/">All jobs</Link>
		@try {
			@if (detail === null) {
				<section>
					<h1>Job not found</h1>
					<p>This job does not exist. It may have had a different number.</p>
				</section>
			} @else {
				<article>
					<JobHeading
						title={detail.job.title}
						description={detail.job.description}
						priority={detail.job.priority}
						siteName={detail.site.name}
						trade={detail.job.trade}
						state={detail.job.state}
						assignedTo={assignedVendor(detail)}
						assignmentStatus={detail.assignment?.status ?? null}
					/>
					<RunAgent jobId={detail.job.id} jobState={detail.job.state} />
					<QuoteList quotes={detail.quotes} jobState={detail.job.state} />
					<h2>Timeline</h2>
					<JobTimeline events={detail.events} />
					@try {
						<JobLedger
							jobId={detail.job.id}
							entries={ledger.entries}
							balanceCents={ledger.balanceCents}
						/>
					} @pending {
						<p>Loading the ledger</p>
					} @catch (error, reset) {
						<LoadProblem what="the ledger" retry={reset} />
					}
				</article>
			}
		} @pending {
			<p>Loading the job</p>
		} @catch (error, reset) {
			<LoadProblem what="this job" retry={reset} />
		}
	</main>
}

function assignedVendor(detail: JobDetail): string | null {
	if (detail.assignment === null) return null;
	const quoteId = detail.assignment.quoteId;
	const quote = detail.quotes.find((candidate) => candidate.id === quoteId);
	return quote?.vendorName ?? null;
}
