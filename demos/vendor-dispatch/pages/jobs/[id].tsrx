import { computed, state } from '@markless/core';
import { Link, type PageProps } from '@markless/router';
import JobHeading from '../../components/job-heading.tsrx';
import JobTimeline from '../../components/job-timeline.tsrx';
import QuoteRow from '../../components/quote-row.tsrx';
import type { JobDetail } from '../../lib/jobs.ts';
import { loadJobDetail } from '../../lib/load-job-detail.ts';

export default function JobPage({ params }: PageProps<{ id: string }>) @{
	let polls = state(0);

	const detail = computed(async ({ signal }) => {
		polls;
		return await loadJobDetail(params.id, signal);
	});

	<main
		class="job-page"
		attach={() => {
			const timer = setInterval(() => {
				if (!document.hidden) polls++;
			}, 3000);
			return () => clearInterval(timer);
		}}
		onIdle={() => {}}
	>
		<style>
			.job-page {
				max-width: 60rem;
				margin: 0 auto;
				padding: 24px;
			}
			.quotes {
				margin: 0;
				padding: 0;
				list-style: none;
			}
			.problem {
				color: #a01818;
			}
		</style>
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
						siteName={detail.site.name}
						trade={detail.job.trade}
						state={detail.job.state}
						assignedTo={assignedVendor(detail)}
					/>
					<form
						method="post"
						action={`/api/jobs/${detail.job.id}/agent`}
						hidden={detail.job.state !== 'quoting'}
					>
						<button type="submit">Run the agent</button>
					</form>
					<h2>Quotes</h2>
					<ul class="quotes">
						@for (const quote of detail.quotes; key quote.id) {
							<QuoteRow
								id={quote.id}
								vendorName={quote.vendorName}
								amountCents={quote.amountCents}
								distanceKm={quote.distanceKm}
								status={quote.status}
								jobState={detail.job.state}
							/>
						} @empty {
							<li>No quotes yet.</li>
						}
					</ul>
					<h2>Timeline</h2>
					<JobTimeline events={detail.events} />
				</article>
			}
		} @pending {
			<p>Loading the job</p>
		} @catch (error, reset) {
			<div class="problem" role="alert">
				<p>{error.message}</p>
				<button type="button" onClick={reset}>Try again</button>
			</div>
		}
	</main>
}

function assignedVendor(detail: JobDetail): string | null {
	if (detail.assignment === null) return null;
	const quoteId = detail.assignment.quoteId;
	const quote = detail.quotes.find((candidate) => candidate.id === quoteId);
	return quote?.vendorName ?? null;
}
