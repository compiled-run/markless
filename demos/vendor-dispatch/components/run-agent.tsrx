import { element, state } from '@markless/core';
import { errorReason } from '../lib/error-text.ts';
import type { JobState } from '../lib/jobs.ts';
import { agentPath, runAgent } from '../lib/run-agent.ts';

type RunAgentProps = {
	readonly jobId: number;
	readonly jobState: JobState;
};

export default function RunAgent({ jobId, jobState }: RunAgentProps) @{
	let outcome = state('');
	const area = element<HTMLDivElement>();

	async function run(event: SubmitEvent) {
		event.preventDefault();
		outcome = 'The agent is deciding.';
		area?.focus();
		try {
			const decision = await runAgent(jobId);
			outcome = `The agent decided: ${decision.reason}.`;
		} catch (error) {
			outcome = `The agent did not run: ${errorReason(error)}.`;
			throw error;
		}
	}

	function dismiss(reset: () => void) {
		reset();
		area?.focus();
	}

	<div class="agent" el={area} tabindex={-1}>
		<style>
			.agent {
				margin: 16px 0;
			}
			.problem {
				color: #a01818;
			}
		</style>
		@try {
			<form
				method="post"
				action={agentPath(jobId)}
				onSubmit={run}
				hidden={jobState !== 'quoting'}
			>
				<button type="submit">Run the agent</button>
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
	</div>
}
