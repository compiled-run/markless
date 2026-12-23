import { computed, element } from '@markless/core';
import { agentChat } from '../lib/agent-chat.tsrx';
import { approvalOf } from '../lib/requests.ts';
import ApprovalText from './ApprovalText.tsrx';

// T3's TimelinePendingApprovalRow: what is asked, the request itself, then the answers.
export default function ApprovalCard({ id }: { readonly id: string }) @{
	const chat = agentChat();
	const approval = computed(() => approvalOf(chat.approvals, id));
	const more = element<HTMLDivElement | undefined>();
	const sending = computed(() => chat.deciding === id);

	<div role="group" aria-label={approval.label} data-approval={id} class="my-1.5 flex min-w-0 flex-col gap-2.5 rounded-xl border border-border/60 bg-card p-3 text-xs">
		<div class="flex min-w-0 items-start gap-2">
			<svg class="mt-0.5 size-4 shrink-0 text-warning" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /></svg>
			<div class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
				<span class="min-w-0 text-sm font-medium text-foreground [overflow-wrap:anywhere]">{approval.label}</span>
				<span class="min-w-0 truncate text-muted-foreground empty:hidden">{approval.appName}</span>
			</div>
		</div>
		<div class="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-background px-2.5 py-2">
			<ApprovalText parts={approval.parts} label={approval.detailLabel} detail={approval.hiddenLength > 0 ? 'cut' : 'complete'} command={approval.command} />
			@if (approval.hiddenLength > 0) {
				<>
					<span class="block text-xs text-warning-foreground">{`… ${approval.hiddenLength.toLocaleString('en')} characters in the middle are not shown. The text ends with:`}</span>
					<ApprovalText parts={approval.tail} label="End of the text" detail="end" command={approval.command} />
				</>
			}
		</div>
		@if (approval.reason) {
			<p class="text-muted-foreground select-text [overflow-wrap:anywhere]">{approval.reason}</p>
		}
		@if (approval.answerable) {
			<div class="flex min-w-0 flex-wrap items-center justify-end gap-2">
				@for (const choice of approval.choices; key choice.decision) {
					<button
						type="button"
						data-decision={choice.decision}
						title={choice.warning || undefined}
						disabled={sending}
						onClick={() => chat.decide(choice.requestId, choice.decision)}
						class="min-h-8 cursor-pointer rounded-(--control-radius) border border-border bg-card px-3 text-sm font-medium text-foreground shadow-xs/5 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-64 data-[decision=accept]:border-primary data-[decision=accept]:bg-primary data-[decision=accept]:text-primary-foreground data-[decision=accept]:hover:bg-primary/90 md:min-h-7"
					>{choice.label}</button>
				}
				@if (approval.more.length > 0) {
					<>
						<button
							type="button"
							popovertarget={more}
							aria-label="More approval options"
							disabled={sending}
							class="flex size-8 cursor-pointer items-center justify-center rounded-(--control-radius) border border-border bg-card text-foreground shadow-xs/5 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-64 md:size-7"
						>
							<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></svg>
						</button>
						<div el={more} popover="auto" class="choices m-0 mb-1 rounded-lg border border-border bg-card p-1 text-sm text-foreground shadow-lg/5">
							@for (const choice of approval.more; key choice.decision) {
								<button
									type="button"
									data-decision={choice.decision}
									title={choice.warning || undefined}
									onClick={() => chat.decide(choice.requestId, choice.decision)}
									class="flex min-h-8 w-full cursor-pointer items-center rounded-md px-2 text-start outline-none hover:bg-accent focus-visible:bg-accent md:min-h-7"
								>{choice.label}</button>
							}
						</div>
					</>
				}
			</div>
		} @else {
			<p class="text-warning-foreground">Provider process is gone. Interrupt or restart the run to respond.</p>
		}
		<style>
			.choices {
				position-area: top span-left;
				position-try-fallbacks: flip-block;
			}
		</style>
	</div>
}
