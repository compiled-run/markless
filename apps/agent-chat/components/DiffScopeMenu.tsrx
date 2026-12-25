import { computed, element, state } from '@markless/core';
import { menu } from '@markless/ui';
import type { ReviewCommit, ReviewScope, ReviewTurn } from '../lib/review.ts';

interface Props {
	readonly title: string;
	readonly scope: ReviewScope;
	readonly turns: readonly ReviewTurn[];
	readonly commits: readonly ReviewCommit[];
	readonly commitsNote: string;
	readonly onPick: (scope: ReviewScope) => void;
	readonly onOpen: () => void;
}

// What the panel compares: everything on the branch, what is not committed, a turn, or one commit.
export default function DiffScopeMenu({ title, scope, turns, commits, commitsNote, onPick, onOpen }: Props) @{
	// Written as checked={[scope]}, the menu keeps the first scope it was given.
	const checked = computed(() => [scope]);
	let showing = state(false);
	// A handle on menu.trigger itself reads as undefined in onChange below, so this one is on the text inside it.
	const scopeName = element<HTMLSpanElement | undefined>();

	<menu.root
		radio
		open={showing}
		checked={checked}
		onChange={(value: string) => {
			// A radio menu stays open after a pick; T3 closes this one.
			showing = false;
			scopeName?.closest('button')?.focus({ preventScroll: true });
			onPick(value as ReviewScope);
		}}
		onOpenChange={(open: boolean) => {
			showing = open;
			if (open) onOpen();
		}}
		class="min-w-0 shrink"
	>
		<menu.trigger
			aria-label={`Diff scope: ${title}`}
			class="flex h-6 max-w-full min-w-0 cursor-pointer items-center gap-1 rounded-md bg-foreground/6 px-2 text-xs font-medium text-foreground outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring"
		>
			<span el={scopeName} class="truncate">{title}</span>
			<svg class="size-3.5 shrink-0 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
		</menu.trigger>
		<menu.content aria-label="Diff scope" class="diff-menu z-50 min-w-44 rounded-lg border border-border bg-card p-1 text-sm shadow-menu">
			<menu.item value="branch" class="diff-menu-item">Changes</menu.item>
			<menu.item value="unstaged" class="diff-menu-item">Uncommitted</menu.item>
			<menu.item value="latest" class="diff-menu-item">Latest turn</menu.item>
			@if (turns.length > 0) {
				<menu.item value="turns" submenu class="diff-menu-item">
					<span class="flex-1">Turn</span>
					<menu.itemcontent aria-label="Turn" class="diff-menu z-50 max-h-80 min-w-40 overflow-y-auto rounded-lg border border-border bg-card p-1 text-sm shadow-menu">
						@for (const turn of turns; key turn.scope) {
							<menu.item value={turn.scope} class="diff-menu-item">
								<span class="flex-1">{turn.label}</span>
								<span class="text-xs text-muted-foreground tabular-nums">{turn.time}</span>
							</menu.item>
						}
					</menu.itemcontent>
				</menu.item>
			}
			<menu.item value="commits" submenu class="diff-menu-item">
				<span class="flex-1">Commits</span>
				<menu.itemcontent aria-label="Commits" class="diff-menu z-50 max-h-80 w-96 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-lg border border-border bg-card p-1 text-sm shadow-menu">
					<div>
						@for (const commit of commits; key commit.scope) {
							<menu.item value={commit.scope} title={commit.subject} class="diff-menu-item">
								<span class="min-w-0 flex-1 truncate">{commit.subject}</span>
								<span class="shrink-0 text-xs text-muted-foreground tabular-nums">{commit.ago}</span>
								<span class="shrink-0 font-mono text-xs text-muted-foreground">{commit.sha}</span>
							</menu.item>
						}
					</div>
					@if (commitsNote) {
						<p class="px-2 py-1 text-xs text-muted-foreground">{commitsNote}</p>
					}
				</menu.itemcontent>
			</menu.item>
		</menu.content>
	</menu.root>
}
