import { element } from '@markless/core';
import ApprovalCard from './ApprovalCard.tsrx';
import { agentChat } from '../lib/agent-chat.tsrx';
import { afterThreadShown } from '../lib/t3-client.ts';

// T3's TIMELINE_FOLLOW_REARM_THRESHOLD_PX: within this many pixels of the end, the reader is at the end.
const END_BAND = 40;

function atEnd(box: HTMLElement | undefined, end: HTMLElement | undefined): boolean {
	if (!box || !end) return true;
	return end.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom <= END_BAND;
}

// Desktop: T3's MessagesTimeline rows in a 46rem lane. Below 768px: the phone app's ThreadFeed rows. Its own scroll box, as T3's is,
// keeping the end in view while it follows (T3's useTimelineFollow): the end marker scrolls into view after each thread view is shown.
export default function Timeline() @{
	const chat = agentChat();
	const box = element<HTMLDivElement>();
	const end = element<HTMLDivElement>();

	<div el={box} class="min-h-0 flex-1 overflow-y-auto" onScroll={() => chat.readerScrolled(atEnd(box, end))}>
	<div class="px-4 pt-3 pb-48 md:px-12 md:pt-4">
	<ol class="mx-auto flex w-full max-w-(--chat-content-max-width) flex-col">
		@for (const entry of chat.timeline; key entry.key) {
			<li data-key={entry.key} data-kind={entry.kind} data-streaming={entry.streaming ? 'true' : 'false'} class="list-none">
				@switch (entry.kind) {
					@case 'user': {
						<div class="flex flex-col items-end pb-2 md:pb-4">
							<div data-role="user-text" class="max-w-[85%] rounded-[20px] bg-phone-bubble px-3.5 py-2.5 text-base leading-[23px] whitespace-pre-wrap text-phone-foreground [overflow-wrap:anywhere] md:max-w-[80%] md:rounded-2xl md:bg-message md:p-3 md:text-sm md:leading-relaxed md:text-foreground">{entry.text}</div>
						</div>
					}
					@case 'assistant': {
						<div data-role="assistant-text" class="chat-markdown mb-1 px-1 pb-3 text-base leading-[23px] text-phone-foreground [overflow-wrap:anywhere] md:mb-0 md:py-0.5 md:pb-2 md:text-sm md:leading-relaxed md:text-foreground/90">
							@for (const block of entry.markdown; key block.key) {
								@switch (block.kind) {
									@case 'heading': {
										<p data-md="heading" data-level={block.level}>
										@for (const run of block.runs; key run.key) {
											@if (run.href) {
												<a href={run.href} target="_blank" rel="noreferrer" data-b={run.bold} data-i={run.italic} data-s={run.struck}>{run.text}</a>
											} @else if (run.code) {
												<code>{run.text}</code>
											} @else {
												<span data-b={run.bold} data-i={run.italic} data-s={run.struck}>{run.text}</span>
											}
										}
										</p>
									}
									@case 'li': {
										<p data-md="li" style={`padding-inline-start: ${1.25 * (block.level + 1)}rem`}>
											<span data-md="marker">{block.marker}</span>
										@for (const run of block.runs; key run.key) {
											@if (run.href) {
												<a href={run.href} target="_blank" rel="noreferrer" data-b={run.bold} data-i={run.italic} data-s={run.struck}>{run.text}</a>
											} @else if (run.code) {
												<code>{run.text}</code>
											} @else {
												<span data-b={run.bold} data-i={run.italic} data-s={run.struck}>{run.text}</span>
											}
										}
										</p>
									}
									@case 'quote': {
										<blockquote>
										@for (const run of block.runs; key run.key) {
											@if (run.href) {
												<a href={run.href} target="_blank" rel="noreferrer" data-b={run.bold} data-i={run.italic} data-s={run.struck}>{run.text}</a>
											} @else if (run.code) {
												<code>{run.text}</code>
											} @else {
												<span data-b={run.bold} data-i={run.italic} data-s={run.struck}>{run.text}</span>
											}
										}
										</blockquote>
									}
									@case 'pre': {
										<pre><code>{block.code}</code></pre>
									}
									@case 'hr': {
										<hr />
									}
									@case 'table': {
										<table>
											<thead>
												<tr>
													@for (const cell of block.head; key cell.key) {
														<th>
														@for (const run of cell.runs; key run.key) {
															@if (run.href) {
																<a href={run.href} target="_blank" rel="noreferrer" data-b={run.bold} data-i={run.italic} data-s={run.struck}>{run.text}</a>
															} @else if (run.code) {
																<code>{run.text}</code>
															} @else {
																<span data-b={run.bold} data-i={run.italic} data-s={run.struck}>{run.text}</span>
															}
														}
														</th>
													}
												</tr>
											</thead>
											<tbody>
												@for (const row of block.rows; key row.key) {
													<tr>
														@for (const cell of row.cells; key cell.key) {
															<td>
															@for (const run of cell.runs; key run.key) {
																@if (run.href) {
																	<a href={run.href} target="_blank" rel="noreferrer" data-b={run.bold} data-i={run.italic} data-s={run.struck}>{run.text}</a>
																} @else if (run.code) {
																	<code>{run.text}</code>
																} @else {
																	<span data-b={run.bold} data-i={run.italic} data-s={run.struck}>{run.text}</span>
																}
															}
															</td>
														}
													</tr>
												}
											</tbody>
										</table>
									}
									@default: {
										<p>
										@for (const run of block.runs; key run.key) {
											@if (run.href) {
												<a href={run.href} target="_blank" rel="noreferrer" data-b={run.bold} data-i={run.italic} data-s={run.struck}>{run.text}</a>
											} @else if (run.code) {
												<code>{run.text}</code>
											} @else {
												<span data-b={run.bold} data-i={run.italic} data-s={run.struck}>{run.text}</span>
											}
										}
										</p>
									}
								}
							}
						</div>
					}
					@case 'fold': {
						<div class="mb-2 border-b border-phone-border pt-1 pb-2 md:border-border/60 md:pe-0.5">
							<button
								type="button"
								aria-expanded={entry.expanded ? 'true' : 'false'}
								disabled={entry.streaming}
								onClick={() => chat.toggleFold(entry.runId)}
								class="group flex cursor-pointer items-center gap-1 rounded-md px-1 text-sm leading-relaxed font-medium text-phone-muted tabular-nums select-none hover:text-foreground disabled:cursor-default md:font-normal md:text-muted-foreground"
							>
								<span>{entry.text}</span>
								<svg class="size-3.5 transition-transform group-aria-expanded:rotate-90" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
							</button>
						</div>
					}
					@case 'command': {
						<div class="pb-2">
							<p class="flex min-h-6 min-w-0 items-baseline gap-1.5 px-0.5 text-sm leading-relaxed font-medium text-phone-muted md:font-normal md:text-secondary-label">
								<svg class="size-4 shrink-0 self-center text-icon-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 17 6-6-6-6" /><path d="M12 19h8" /></svg>
								<span class="min-w-0 flex-1 truncate">{entry.text}</span>
							</p>
							<div class="ms-1 mt-0.5 mb-1.5 space-y-1.5 ps-6 font-mono text-2xs leading-relaxed break-words whitespace-pre-wrap select-text">
								<div data-role="command-input" class="text-foreground/85">{entry.input}</div>
								<div data-role="command-output" class="max-h-80 overflow-auto text-muted-foreground">{entry.output}</div>
								<div data-role="command-exit" class="text-muted-foreground">Exit code: {entry.exitCode || 'not reported'}</div>
							</div>
						</div>
					}
					@case 'file': {
						<div class="pb-2">
							<p class="flex min-h-6 min-w-0 items-baseline gap-1.5 px-0.5 text-sm leading-relaxed font-medium text-phone-muted md:font-normal md:text-secondary-label">
								<svg class="size-4 shrink-0 self-center text-icon-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
								<span class="min-w-0 flex-1 truncate">{entry.text}</span>
							</p>
							<p data-role="file-change" class="ms-1 mt-0.5 mb-1.5 flex flex-wrap items-center gap-2 ps-6 font-mono text-2xs leading-relaxed">
								<span class="text-foreground">{entry.fileName}</span>
								<span class="text-diff-addition">{entry.additions || entry.deletions ? `+${entry.additions || 0}` : ''}</span>
								<span class="text-diff-deletion">{entry.additions || entry.deletions ? `-${entry.deletions || 0}` : 'no line counts reported'}</span>
							</p>
						</div>
					}
					@default: {
						<p data-role="other" class="flex min-h-6 items-center gap-1.5 px-0.5 pb-2 text-sm leading-relaxed font-medium text-phone-muted md:font-normal md:text-secondary-label">
							<span class="size-1.5 shrink-0 rounded-full bg-icon-muted/60 ms-1.25 me-1.25"></span>
							{entry.text}
						</p>
					}
				}
			</li>
		}
		@for (const approval of chat.approvals; key approval.id) {
			<li data-kind="approval" class="list-none"><ApprovalCard id={approval.id} /></li>
		}
	</ol>
	</div>
	<div el={end} class="h-px" attach={(marker) => {
		if (chat.follow === 'following') marker.scrollIntoView();
		return afterThreadShown(() => {
			if (chat.follow === 'following') marker.scrollIntoView();
		});
	}} onIdle={() => {}}></div>
	</div>
}
