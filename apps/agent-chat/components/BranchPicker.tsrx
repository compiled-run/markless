import { element, state } from '@markless/core';
import { popover } from '@markless/ui';
import type { BranchRow } from '../lib/git-rules.ts';
import { focusMessageBox } from '../lib/focus.ts';
import GitIcon from './GitIcon.tsrx';

interface Props {
	readonly branch: string;
	/** The row of the details card, or the control under the message box. */
	readonly look: 'row' | 'strip';
	/** Whether a new worktree starts from the remote; null where that is no question. */
	readonly fromRemote: boolean | null;
	readonly onRemote: (isRemote: boolean) => void;
	readonly rows: readonly BranchRow[];
	readonly note: string;
	readonly isBusy: boolean;
	readonly onOpen: () => void;
	readonly onSearch: (typed: string) => void;
	readonly onMore: () => void;
	readonly onPick: (name: string) => void;
}

// The branch this thread's folder is on. Typing a name nobody has offers to create it.
export default function BranchPicker({ branch, look, fromRemote, onRemote, rows, note, isBusy, onOpen, onSearch, onMore, onPick }: Props) @{
	const branchSearch = element<HTMLInputElement | undefined>();
	let showing = state(false);
	let typed = state('');
	let at = state(0);

	function pick(row: BranchRow | undefined) {
		if (!row || row.isBlocked) return;
		showing = false;
		focusMessageBox();
		onPick(row.name);
	}

	<popover.root
		open={showing}
		onChange={(next: boolean) => {
			showing = next;
			if (!next) return;
			typed = '';
			at = 0;
			onOpen();
			branchSearch?.focus({ preventScroll: true });
		}}
		class={look === 'row' ? 'w-full' : 'min-w-0'}
	>
		<popover.trigger disabled={isBusy} aria-label={`Branch: ${branch || 'Select ref'}`} class={look === 'row' ? 'details-row details-split w-full' : 'strip-control'}>
			<GitIcon icon="branch" />
			<span class="min-w-0 flex-1 truncate text-left">{branch || 'Select ref'}</span>
			@if (look === 'row') {
				<svg class="size-4 shrink-0 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
			}
		</popover.trigger>
		<popover.content aria-label="Branches" data-look={look} class="diff-menu branch-picker z-50 flex flex-col overflow-hidden rounded-lg border border-border bg-card text-sm shadow-menu">
			<label class="mx-3 mt-2.5 flex h-[33px] shrink-0 items-center gap-1 border-b border-border/70 pb-1.5 focus-within:border-ring">
			<svg class="size-4 shrink-0 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 21-4.34-4.34M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0" /></svg>
			<input
				el={branchSearch}
				type="search"
				role="combobox"
				aria-expanded="true"
				aria-controls={`${look}-branch-rows`}
				aria-activedescendant={rows[at] ? `${look}-branch-row-${at}` : undefined}
				aria-label="Search refs"
				placeholder="Search refs..."
				value={typed}
				onInput={(event) => {
					typed = event.currentTarget.value;
					at = 0;
					onSearch(typed);
				}}
				onKeyDown={(event) => {
					if (event.isComposing || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter')) return;
					event.preventDefault();
					if (event.key === 'Enter') {
						pick(rows.at(at));
						return;
					}
					at = Math.min(rows.length - 1, Math.max(0, at + (event.key === 'ArrowDown' ? 1 : -1)));
					document.getElementById(`${look}-branch-row-${at}`)?.scrollIntoView({ block: 'nearest' });
				}}
				class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-placeholder"
			/>
			</label>
			<div
				id={`${look}-branch-rows`}
				role="listbox"
				aria-label="Refs"
				onScroll={(event) => {
					const list = event.currentTarget;
					if (list.scrollTop + list.clientHeight * 1.5 >= list.scrollHeight) onMore();
				}}
				class="max-h-56 overflow-y-auto overscroll-contain px-2 py-3 empty:hidden"
			>
				@for (const row of rows; index place; key `${row.kind}:${row.name}`) {
					<div
						id={`${look}-branch-row-${place}`}
						role="option"
						aria-selected={place === at ? 'true' : 'false'}
						aria-disabled={row.isBlocked ? 'true' : undefined}
						title={row.name}
						onPointerEnter={() => { at = place; }}
						onClick={() => pick(row)}
						class="diff-menu-item aria-disabled:cursor-not-allowed aria-disabled:opacity-64 aria-selected:bg-accent"
					>
						<span class="min-w-0 flex-1 truncate">{row.kind === 'create' ? `Create new ref "${row.name}"` : row.name}</span>
						<span class="shrink-0 text-[10px] text-muted-foreground/70">{row.badge}</span>
					</div>
				}
			</div>
			@if (note) {
				<p role="status" class="px-3 py-2 text-xs text-muted-foreground">{note}</p>
			}
			@if (fromRemote !== null) {
				<label class="remote-switch" title="Uses the latest commit of the base branch’s tracked remote branch, even if its name differs. Otherwise uses the same-named branch on origin. Uses your local branch if that remote branch is missing.">
					<svg class="size-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5" /></svg>
					<span class="min-w-0 flex-1 truncate">Start from remote</span>
					<input type="checkbox" role="switch" aria-label="Start worktree from remote" checked={fromRemote} onChange={(event) => onRemote(event.currentTarget.checked)} />
				</label>
			}
		</popover.content>
	</popover.root>
}
