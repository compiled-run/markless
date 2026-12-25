import { computed } from '@markless/core';
import Elapsed from './Elapsed.tsrx';
import { agentChat } from '../lib/agent-chat.tsrx';

// The first message of a thread, as the timeline will show it, from the press until the timeline has it.
export default function JustSent() @{
	const chat = agentChat();
	const text = computed(() => chat.leaving?.text ?? '');
	const isMakingWorktree = computed(() => chat.leaving?.isMakingWorktree ?? false);
	const since = computed(() => chat.leaving?.since ?? 0);

	<>
		<div class="flex flex-col items-end pb-11">
			<div data-role="user-text" class="max-w-[85%] rounded-[20px] bg-phone-bubble px-3.5 py-2.5 text-base leading-[23px] whitespace-pre-wrap text-phone-foreground [overflow-wrap:anywhere] md:max-w-[80%] md:rounded-2xl md:bg-message md:p-3 md:text-sm md:leading-relaxed md:text-foreground">{text}</div>
		</div>
		<div data-role="working" class="mb-1.5 border-b border-phone-border pt-1 pb-2 md:border-border/60">
			<p class="flex h-6 items-baseline px-1 text-sm leading-relaxed font-medium text-phone-muted tabular-nums md:font-normal md:text-muted-foreground">
				@if (isMakingWorktree) {
					<span data-live="true" class="work-label">Setting up worktree…</span>
				} @else {
					<><span class="whitespace-pre">Working for </span><Elapsed since={since} /></>
				}
			</p>
		</div>
	</>
}
