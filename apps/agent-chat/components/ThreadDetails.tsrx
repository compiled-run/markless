import { computed } from '@markless/core';
import { watchCard, isClosedFor } from '../lib/details-card.ts';
import { agentChat } from '../lib/agent-chat.tsrx';
import { diffPanel } from '../lib/diff-panel.tsrx';
import { shortCount } from '../lib/diff-patch.ts';
import { git } from '../lib/git.tsrx';
import { machineIcon } from '../lib/machine.ts';
import BranchPicker from './BranchPicker.tsrx';
import GitActions from './GitActions.tsrx';
import GitIcon from './GitIcon.tsrx';

// T3's thread details: the branch, the git action and the change count of the folder this thread works in.
export default function ThreadDetails({ threadId }: { readonly threadId: string }) @{
	const chat = agentChat();
	const repo = git();
	const diff = diffPanel();
	const view = computed(() => repo.view);
	const isBeside = computed(() => !isClosedFor(repo.closedCards, threadId));

	<div
		id="thread-details"
		role={repo.over === 'open' ? 'dialog' : 'complementary'}
		aria-label="Thread details"
		data-beside={isBeside ? 'true' : 'false'}
		data-over={repo.over === 'open' ? 'true' : 'false'}
		data-phase={view.phase}
		attach={(card) => watchCard(card, (byKey) => {
			repo.putCardAway();
			if (byKey) document.querySelector<HTMLElement>('[data-details-toggle]:not([hidden])')?.focus({ preventScroll: true });
		})}
		class="details-card"
	>
		<div class="details-row">
			<svg class="-mx-px size-4.5 shrink-0 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={machineIcon(chat.machine)} /></svg>
			<span class="truncate">{chat.environment}</span>
		</div>
		<div class="details-row">
			<GitIcon icon={chat.threadWorktree === '' ? 'folder' : 'worktree'} />
			<span class="truncate">{chat.threadWorktree || 'Local checkout'}</span>
		</div>
		<hr class="details-line" />
		@if (view.phase === 'plain') {
			<button type="button" disabled={!view.mayWrite || view.quick.label === 'Initializing...'} onClick={() => repo.initialize()} class="details-row w-full disabled:opacity-64">
				<GitIcon icon="init" />
				<span class="truncate">{view.quick.label === 'Initializing...' ? 'Initializing...' : 'Initialize Git'}</span>
			</button>
		} @else if (view.phase === 'repository') {
			<>
				<BranchPicker
					branch={view.branch}
					rows={view.branches}
					note={view.branchesNote}
					isBusy={view.isSwitching}
					onOpen={() => repo.openBranches()}
					onSearch={(typed) => repo.searchBranches(typed)}
					onMore={() => repo.moreBranches()}
					onPick={(name) => repo.pickBranch(name)}
				/>
				<GitActions />
				<button
					type="button"
					onClick={() => {
						repo.putCardAway();
						if (diff.panel !== 'open') diff.toggle();
					}}
					class="details-row w-full"
				>
					<GitIcon icon="changes" />
					<span class="shrink-0">Changes</span>
					<span title={view.changes.note} class="min-w-0 flex-1 truncate text-left font-normal text-muted-foreground">{view.changes.note}</span>
					<span role="group" aria-label={`${view.changes.additions} additions, ${view.changes.deletions} deletions`} class="flex shrink-0 gap-2 font-mono tabular-nums">
						<span aria-hidden="true" class={view.changes.additions > 0 ? 'text-diff-addition' : 'text-muted-foreground'}>+{shortCount(view.changes.additions)}</span>
						<span aria-hidden="true" class={view.changes.deletions > 0 ? 'text-diff-deletion' : 'text-muted-foreground'}>-{shortCount(view.changes.deletions)}</span>
					</span>
				</button>
			</>
		}
	</div>
}
