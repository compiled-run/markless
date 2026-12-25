import { element } from '@markless/core';
import ApprovalCard from './ApprovalCard.tsrx';
import BackgroundSetup from './BackgroundSetup.tsrx';
import CopyButton from './CopyButton.tsrx';
import Elapsed from './Elapsed.tsrx';
import JustSent from './JustSent.tsrx';
import Markdown from './Markdown.tsrx';
import GivenAnswers from './GivenAnswers.tsrx';
import RetrySetup from './RetrySetup.tsrx';
import SetupCard from './SetupCard.tsrx';
import StepIcon from './StepIcon.tsrx';
import { agentChat } from '../lib/agent-chat.tsrx';
import { followEnd, toEnd, whereReaderWent } from '../lib/follow.ts';

// Desktop: T3's MessagesTimeline rows in a 46rem lane. Below 768px: the phone app's ThreadFeed rows. Its own scroll box, as T3's is.
export default function Timeline() @{
	const chat = agentChat();
	const box = element<HTMLDivElement>();
	const list = element<HTMLOListElement>();

	<>
	<div el={box} class="conversation-scroll min-h-0 flex-1 overflow-y-auto" onScroll={() => chat.readerScrolled(whereReaderWent(box))}
		attach={() => followEnd(box, list, () => chat.follow === 'following')}
		onIdle={() => {}}>
	<div class="conversation-lane px-4 pt-3 pb-40 md:pb-39 md:px-12 md:pt-4">
	<ol el={list} class="conversation-column mx-auto flex w-full max-w-(--chat-content-max-width) flex-col">
		@for (const entry of chat.timeline; key entry.key) {
			<li data-key={entry.key} data-kind={entry.kind} data-streaming={entry.streaming ? 'true' : 'false'} data-arriving={entry.arriving ? 'true' : 'false'} data-step={entry.isStep ? 'true' : 'false'} class="list-none">
				@switch (entry.kind) {
					@case 'user': {
						<div class="message-turn flex flex-col items-end gap-1 pb-4">
							@for (const comment of entry.comments; key comment.key) {
								<figure data-role="user-comment" class="m-0 w-full max-w-[85%] rounded-lg border border-border/70 bg-card p-3 md:max-w-[80%]">
									<figcaption class="text-xs font-medium text-foreground">{comment.path}<span class="block text-2xs font-normal text-muted-foreground">{comment.place}</span></figcaption>
									@if (comment.text) {
										<p class="my-2 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{comment.text}</p>
									}
									<pre class="m-0 mt-2 overflow-x-auto rounded-md border border-border/60 font-mono text-2xs leading-5">
										@for (const line of comment.lines; key line.key) {
											<span data-line={line.kind} class="comment-line">{line.text}</span>
										}
									</pre>
								</figure>
							}
							@if (entry.text) {
								<div data-role="user-text" class="max-w-[85%] rounded-[20px] bg-phone-bubble px-3.5 py-2.5 text-base leading-[23px] text-phone-foreground [overflow-wrap:anywhere] md:max-w-[80%] md:rounded-2xl md:bg-message md:p-3 md:text-sm md:leading-relaxed md:text-foreground"><h3 class="sr-only">You</h3><Markdown blocks={entry.markdown} /></div>
							}
							<div class="message-actions pe-1">
								<p class="text-xs text-muted-foreground tabular-nums">{entry.time}</p>
								@if (entry.text) {
									<CopyButton label="Copy message" text={entry.text} />
								}
							</div>
						</div>
					}
					@case 'assistant': {
						<div data-role="assistant-text" data-settled={entry.time ? 'true' : 'false'} class="message-turn px-1 pt-0.5 pb-2.5 text-base leading-[23px] text-phone-foreground [overflow-wrap:anywhere] data-[settled=true]:pb-4.5 md:text-sm md:leading-relaxed md:text-foreground/90">
							<h3 class="sr-only">Agent</h3>
							<Markdown blocks={entry.markdown} />
							@if (entry.time) {
								<div class="message-actions mt-1.5">
									<CopyButton label="Copy message" text={entry.text} />
									<p class="text-xs text-muted-foreground tabular-nums">{entry.time}</p>
								</div>
							}
						</div>
					}
					@case 'footer': {
						<div data-role="footer" class="message-actions mt-0.5 mb-4 px-1">
							<CopyButton label="Copy message" text={entry.text} />
							<p class="text-xs text-muted-foreground tabular-nums">{entry.time}</p>
						</div>
					}
					@case 'fold': {
						<div class="mb-1.5 border-b border-phone-border pt-1 pb-2 md:border-border/60 md:pe-0.5">
							<button
								type="button"
								aria-expanded={entry.expanded ? 'true' : 'false'}
								onClick={() => chat.toggleFold(entry.runId)}
								class="group flex cursor-pointer items-center gap-1 rounded-md px-1 text-sm leading-relaxed font-medium text-phone-muted tabular-nums select-none hover:text-foreground md:font-normal md:text-muted-foreground"
							>
								<span>{entry.text}</span>
								<svg class="size-3.5 transition-transform group-aria-expanded:rotate-90" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
							</button>
						</div>
					}
					@case 'working': {
						<div data-role="working" class="mb-1.5 border-b border-phone-border pt-1 pb-2 md:border-border/60">
							<div class="flex h-6 items-baseline px-1 text-sm leading-relaxed font-medium text-phone-muted tabular-nums md:font-normal md:text-muted-foreground">
								@if (entry.setup === 'making') {
									<span data-live="true" class="work-label">Setting up worktree…</span>
								} @else {
									<><span class="whitespace-pre">Working for </span><Elapsed since={entry.since} /></>
								}
								@if (entry.setup === 'behind') {
									<BackgroundSetup />
								}
							</div>
						</div>
					}
					@case 'setup': {
						<SetupCard />
					}
					@case 'thoughts': {
						<div class="ms-7 max-h-96 overflow-auto px-0.5 pt-1 pb-3 text-sm leading-relaxed whitespace-pre-wrap text-phone-muted select-text md:text-muted-foreground">{entry.text}</div>
					}
					@case 'problem': {
						<div class="work-step">
							<p data-notice={entry.isNotice ? 'true' : 'false'} class="work-line">
								<span data-failed={entry.isFailed ? 'true' : 'false'} class="work-icon"><StepIcon icon={entry.icon} /></span>
								<span data-role="step" class={entry.isFailed ? 'min-w-0 font-medium [overflow-wrap:anywhere] text-diff-deletion' : 'min-w-0 font-medium [overflow-wrap:anywhere]'}>{entry.text}</span>
							</p>
							@if (entry.reason !== '') {
								<p class="ms-8 py-1 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] text-foreground/80">{entry.reason}</p>
							}
							@if (entry.retry !== '') {
								<RetrySetup of={entry.retry} />
							}
						</div>
					}
					@case 'line': {
						<div class="work-step">
							<p data-notice={entry.isNotice ? 'true' : 'false'} class="work-line">
								<span role={entry.isFailed ? 'img' : undefined} aria-label={entry.isFailed ? 'Tool call failed' : undefined} data-failed={entry.isFailed ? 'true' : 'false'} class="work-icon"><StepIcon icon={entry.icon} /></span>
								<span data-role="step" data-live={entry.streaming ? 'true' : 'false'} class="work-label">{entry.text}<span class="whitespace-pre-wrap opacity-70 empty:hidden">{entry.aside}</span></span>
							</p>
							@if (entry.retry !== '') {
								<RetrySetup of={entry.retry} />
							}
						</div>
					}
					@default: {
						<div class="work-step">
							@if (entry.thought) {
								<p data-role="thought" class="work-line items-start">
									<span class="work-icon"><StepIcon icon="brain" /></span>
									<span class="line-clamp-4 min-w-0 flex-1">{entry.thought}</span>
								</p>
							}
							<button type="button" aria-expanded={entry.expanded ? 'true' : 'false'} onClick={() => chat.toggleRow(entry.opens)} data-notice={entry.isNotice ? 'true' : 'false'} class="work-line group cursor-pointer rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-inset">
								<span role={entry.isFailed ? 'img' : undefined} aria-label={entry.isFailed ? 'Tool call failed' : undefined} data-failed={entry.isFailed ? 'true' : 'false'} class="work-icon"><StepIcon icon={entry.icon} /></span>
								<span data-role="step" data-live={entry.streaming ? 'true' : 'false'} class="work-label">{entry.text}</span>
								<span data-role="answer" data-open={entry.expanded ? 'true' : 'false'} class="work-answer">{entry.answer}</span>
								<svg class="size-3 shrink-0 text-icon-muted opacity-0 transition group-hover:opacity-70 group-focus-visible:opacity-70 group-aria-expanded:rotate-90 group-aria-expanded:opacity-70 pointer-coarse:opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
							</button>
							@if (entry.detail && entry.detail.kind === 'answers') {
								<GivenAnswers answers={entry.detail.answers} />
							} @else if (entry.detail) {
								<div data-role="step-detail" class="ms-1 mt-0.5 mb-1.5 space-y-1.5 ps-6 pb-2 font-mono text-2xs leading-relaxed break-words whitespace-pre-wrap select-text">
									@if (entry.detail.kind === 'command') {
										<>
											<div data-role="command-input" class="text-foreground/85">{entry.detail.input}</div>
											@if (entry.detail.output) {
												<div data-role="command-output" class="max-h-80 overflow-auto text-muted-foreground">{entry.detail.output}</div>
											}
											@if (entry.detail.exitCode && entry.detail.exitCode !== '0') {
												<div data-role="command-exit" class="text-diff-deletion">exit {entry.detail.exitCode}</div>
											}
										</>
									} @else if (entry.detail.kind === 'file') {
										<p data-role="file-change" class="flex flex-wrap items-center gap-2">
											<span class="text-foreground">{entry.detail.input}</span>
											@if (entry.detail.additions || entry.detail.deletions) {
												<>
													<span class="text-diff-addition">+{entry.detail.additions || '0'}</span>
													<span class="text-diff-deletion">-{entry.detail.deletions || '0'}</span>
												</>
											}
										</p>
									} @else {
										<div class="max-h-80 overflow-auto text-muted-foreground">{entry.detail.output}</div>
									}
								</div>
							}
						</div>
					}
				}
			</li>
		}
		@for (const approval of chat.approvals; key approval.id) {
			<li data-kind="approval" class="list-none"><ApprovalCard id={approval.id} /></li>
		}
	</ol>
	@if (chat.leaving) {
		<div class="just-sent conversation-column mx-auto w-full max-w-(--chat-content-max-width)"><JustSent /></div>
	}
	@if (chat.sync.phase !== 'none') {
		<p role={chat.sync.phase === 'failed' || chat.sync.phase === 'lost' ? 'alert' : 'status'} data-kind="sync" class="sync-line conversation-column mx-auto w-full max-w-(--chat-content-max-width)">{chat.sync.text}</p>
	}
	</div>
	</div>
	@if (chat.follow === 'released') {
		<div class="conversation-lane to-end pointer-events-none absolute inset-x-0 z-30 flex justify-center px-4">
			<button type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => {
				chat.readerScrolled('end');
				toEnd(box);
			}} class="to-end-button">
				<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
				Scroll to end
			</button>
		</div>
	}
	</>
}
