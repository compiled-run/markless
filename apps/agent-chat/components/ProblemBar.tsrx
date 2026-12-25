import { computed, state } from '@markless/core';
import { agentChat } from '../lib/agent-chat.tsrx';

// T3's banner over the conversation: what went wrong with the last run, or with what was just asked for.
export default function ProblemBar() @{
	const chat = agentChat();
	// The error opened in full: another one starts closed again.
	const opened = state({ text: '' });
	const isOpen = computed(() => opened.text === chat.problem.text);

	<>
		@if (chat.problem.text !== '') {
			<div class="problem-lane pointer-events-none absolute inset-x-0 top-0 z-30">
				<div role="alert" data-tone={chat.problem.isLimit ? 'warning' : 'error'} class="problem-bar">
					<svg class="problem-sign" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></svg>
					<div class="min-w-0">
						<p data-cut={chat.problem.isLong && !isOpen ? 'true' : 'false'} class="problem-text">{isOpen ? chat.problem.text : chat.problem.short}</p>
						@if (chat.problem.isLong) {
							<button type="button" aria-expanded={isOpen ? 'true' : 'false'} onClick={() => { opened.text = isOpen ? '' : chat.problem.text; }} class="problem-more">{isOpen ? 'Show less' : 'Show full error'}</button>
						}
					</div>
					<button type="button" aria-label="Dismiss error" onClick={() => chat.dismissProblem()} class="problem-close">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
					</button>
				</div>
			</div>
		}
		<style>
			.problem-bar {
				--tone: var(--destructive);
				pointer-events: auto;
				display: flex;
				align-items: flex-start;
				gap: 0.5rem;
				width: fit-content;
				max-width: min(48rem, calc(100% - 2rem));
				margin: 0.75rem auto 0;
				padding: 1rem 0.875rem 0.75rem;
				border: 1px solid color-mix(in srgb, var(--tone) 32%, transparent);
				border-radius: 0.75rem;
				background: linear-gradient(color-mix(in srgb, var(--tone) 4%, transparent) 0 0), color-mix(in srgb, var(--background) 80%, transparent);
				backdrop-filter: blur(12px);
				font-size: 0.875rem;
				line-height: 1.25rem;
				color: color-mix(in srgb, var(--color-red-700) 80%, transparent);
			}
			@media (width >= 640px) {
				.problem-bar {
					padding-block-start: 0.875rem;
				}
			}
			.problem-bar[data-tone='warning'] {
				--tone: var(--warning);
				color: color-mix(in srgb, var(--warning-foreground) 80%, transparent);
			}
			.problem-sign {
				width: 1rem;
				height: 1.25rem;
				flex-shrink: 0;
				color: var(--tone);
			}
			.problem-text {
				margin: 0;
				white-space: pre-wrap;
				overflow-wrap: anywhere;
			}
			.problem-text[data-cut='true'] {
				display: -webkit-box;
				overflow: hidden;
				-webkit-box-orient: vertical;
				-webkit-line-clamp: 3;
			}
			.problem-more {
				margin-top: 0.25rem;
				font-weight: 500;
				color: var(--muted-foreground);
				cursor: pointer;
			}
			.problem-more:hover {
				color: var(--foreground);
				text-decoration: underline;
				text-underline-offset: 2px;
			}
			.problem-close {
				display: flex;
				width: 1.5rem;
				height: 1.5rem;
				margin-block: -0.125rem;
				flex-shrink: 0;
				align-items: center;
				justify-content: center;
				border-radius: 0.375rem;
				color: var(--tone);
				cursor: pointer;
			}
			.problem-close:hover {
				background: var(--accent);
			}
			.problem-close svg {
				width: 0.875rem;
				height: 0.875rem;
			}
			.problem-close:focus-visible,
			.problem-more:focus-visible {
				outline: 2px solid var(--ring);
			}
		</style>
	</>
}
