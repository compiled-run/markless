import { computed, element, state } from '@markless/core';
import { agentPath, askAgent, runQueuedTask } from '../../lib/agent/run.ts';
import type { AgentRunRecord } from '../../lib/agent/runs.ts';
import { decisionText, howDecided, stepLines } from '../../lib/agent/text.ts';
import { errorReason } from '../../lib/error-text.ts';
import type { JobState } from '../../lib/jobs/jobs.ts';

type JobAgentProps = {
	readonly jobId: number;
	readonly jobState: JobState;
	readonly runs: readonly AgentRunRecord[];
};

export default function JobAgent({ jobId, jobState, runs }: JobAgentProps) @{
	let outcome = state('');
	const area = element<HTMLElement>();
	const heading = element<HTMLHeadingElement>();

	const decision = computed(() => decisionText(runs[0]));
	const how = computed(() => howDecided(runs[0]));
	const reason = computed(() => runs[0]?.reason ?? '');
	const steps = computed(() => stepLines(runs[0]));

	async function ask(event: SubmitEvent) {
		event.preventDefault();
		area?.focus();
		try {
			const taskId = await askAgent(jobId);
			outcome = `Queued for the agent as task ${taskId}. Its run shows here once the queue runs it.`;
		} catch (error) {
			outcome = `The agent was not asked: ${errorReason(error)}.`;
			throw error;
		}
	}

	async function runNow() {
		outcome = await runQueuedTask();
	}

	function dismiss(reset: () => void) {
		reset();
		area?.focus();
	}

	<section class="agent" el={area} tabindex={-1} aria-labelledby={heading}>
		<style>
			.agent {
				margin: 16px 0;
			}
			.steps {
				margin: 4px 0;
			}
			.how {
				font-weight: 600;
			}
			.problem {
				color: #a01818;
			}
		</style>

		<h2 el={heading}>Agent</h2>

		@if (decision === '') {
			<p>The agent has not decided anything for this job yet.</p>
		} @else {
			<div>
				<p>
					<strong>{decision}.</strong> {reason}
				</p>
				<p class="how">{how}</p>
				<ol class="steps" aria-label="Steps the agent took">
					@for (const step of steps; key step) {
						<li>{step}</li>
					} @empty {
						<li>It used no tools.</li>
					}
				</ol>
			</div>
		}

		@try {
			<form method="post" action={agentPath(jobId)} onSubmit={ask} hidden={jobState !== 'quoting'}>
				<button type="submit">Ask the agent now</button>
				<button type="button" onClick={runNow}>
					Run the queue's next task now
				</button>
			</form>
		} @catch (error, reset) {
			<p class="problem">
				{error.message}
				<button type="button" onClick={() => dismiss(reset)}>
					Dismiss
				</button>
			</p>
		}

		<p role="status">{outcome}</p>
	</section>
}
