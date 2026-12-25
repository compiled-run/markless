import { computed, state } from '@markless/core';
import { agentChat } from '../lib/agent-chat.tsrx';
import { terminals } from '../lib/terminals.tsrx';
import Elapsed from './Elapsed.tsrx';
import SetupIcon from './SetupIcon.tsrx';

const BUTTON = 'setup-button';

// The steps that make a thread's own worktree, where the agent's work will stand.
export default function SetupCard() @{
	const chat = agentChat();
	const drawer = terminals();
	const setup = computed(() => chat.setup);
	let showing = state(false);

	@if (setup) {
		<section aria-label="Worktree setup" data-phase={setup.phase} class="setup-card">
			@if (!setup.isBehind && setup.phase !== 'running' && setup.phase !== 'done') {
				<p data-tone={setup.tone} class="setup-head"><span class="min-w-0 flex-1 truncate">{setup.title}</span><span class="shrink-0 text-xs text-muted-foreground">{setup.took}</span></p>
			}
			@if (setup.isBehind && setup.phase !== 'running') {
				<p class="work-line" data-stage="summary">
					<span class="work-icon"><SetupIcon status={setup.tone === 'plain' && setup.phase === 'done' ? 'done' : 'failed'} /></span>
					<span class="work-label flex-1">{setup.title}</span>
					<span class="shrink-0 text-xs tabular-nums">{setup.took}</span>
				</p>
			} @else {
				<ol class="m-0 list-none p-0">
					@for (const stage of setup.stages; key stage.id) {
						<li data-stage={stage.id} data-status={stage.status} class="setup-stage">
							<div class="work-line">
								<span class="work-icon"><SetupIcon status={stage.status} /></span>
								<span data-live={stage.status === 'running' ? 'true' : 'false'} class="work-label flex-1">{stage.label}</span>
								<span class="max-w-1/2 min-w-0 truncate text-xs tabular-nums empty:hidden">{stage.note}</span>
								@if (stage.since > 0) {
									<span class="shrink-0 text-xs"><Elapsed since={stage.since} /></span>
								} @else {
									<span class="shrink-0 text-xs tabular-nums empty:hidden">{stage.took}</span>
								}
							</div>
							@if (stage.output.length > 0) {
								<pre data-failed={stage.status === 'failed' ? 'true' : 'false'} class="setup-output">
									@for (const line of stage.output; key line.key) {
										<span>{line.text || '\u00a0'}</span>
									}
								</pre>
							}
						</li>
					}
				</ol>
			}
			@if (setup.error) {
				<p class="mt-1 ms-8 text-xs text-muted-foreground">{setup.error}</p>
			}
			<div class="setup-actions">
				<button type="button" aria-expanded={showing ? 'true' : 'false'} onClick={() => { showing = !showing; }} class={BUTTON}>
					<svg class={showing ? 'size-3.5 rotate-90' : 'size-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
					Details
				</button>
				@if (setup.terminalId && drawer.view.mayUse) {
					<button type="button" onClick={() => drawer.reveal(setup.terminalId)} class={BUTTON}>
						<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 17 6-6-6-6M12 19h8" /></svg>
						Open terminal
					</button>
				}
				@if (setup.mayCancel) {
					<button type="button" onClick={() => chat.cancelSetup()} class={BUTTON}>
						<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
						Cancel
					</button>
				}
			</div>
			@if (showing) {
				<dl class="setup-facts">
					@for (const fact of setup.facts; key fact.name) {
						<div class="contents"><dt>{fact.name}</dt><dd title={fact.value}>{fact.value}</dd></div>
					}
				</dl>
			}
		</section>
	}
}
