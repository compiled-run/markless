import { computed, state } from '@markless/core';
import { Link, type PageProps } from '@markless/router';
import JobHeading from '../../components/jobs/heading.tsrx';
import JobLedger from '../../components/jobs/ledger.tsrx';
import JobTimeline from '../../components/jobs/timeline.tsrx';
import LoadProblem from '../../components/load-problem.tsrx';
import QuoteList from '../../components/quotes/list.tsrx';
import JobAgent from '../../components/agent/job-agent.tsrx';
import StaleNotice from '../../components/stale-notice.tsrx';
import { isCheckOut } from '../../lib/checks-out.ts';
import type { JobDetail } from '../../lib/jobs/jobs.ts';
import { loadJobDetail } from '../../lib/jobs/load-detail.ts';
import { loadAgentRuns } from '../../lib/agent/load-runs.ts';
import { loadLedger } from '../../lib/ledger/load.ts';

export default function JobPage({ params }: PageProps<{ id: string }>) @{
	let polls = state(0);
	let now = state(Date.now());

	const detail = computed(async ({ signal }) => {
		polls;
		return await loadJobDetail(params.id, signal);
	});
	const agentRuns = computed(async ({ signal }) => {
		polls;
		return await loadAgentRuns(params.id, signal);
	});
	const ledger = computed(async ({ signal }) => {
		polls;
		return await loadLedger(params.id, signal);
	});

	<main
		class="page"
		attach={() => {
			const timer = setInterval(() => {
				now = Date.now();
				if (document.hidden || isCheckOut('job') || isCheckOut('ledger') || isCheckOut('agent-runs')) return;
				polls++;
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
					<StaleNotice loadedAt={detail.loadedAt} now={now} />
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
					<JobAgent jobId={detail.job.id} jobState={detail.job.state} runs={agentRuns.runs} />
					<QuoteList quotes={detail.quotes} jobState={detail.job.state} />
					<JobTimeline
						jobId={detail.job.id}
						events={detail.events}
						olderEventsBefore={detail.olderEventsBefore}
					/>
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
