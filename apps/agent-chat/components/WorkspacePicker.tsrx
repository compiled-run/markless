import { computed, state } from '@markless/core';
import { menu } from '@markless/ui';
import { focusMessageBox } from '../lib/focus.ts';
import { makesWorktree, type NewPlaceView, workspaceLabel } from '../lib/new-place.ts';
import GitIcon from './GitIcon.tsrx';

interface Props {
	readonly start: NewPlaceView;
	/** Under the message box, or as a row of the details card. */
	readonly look: 'strip' | 'row';
	readonly onPick: (kind: 'local' | 'worktree' | 'previous') => void;
}

// Where a new thread works: in the project's folder, in a worktree of its own, or in the last one used.
export default function WorkspacePicker({ start, look, onPick }: Props) @{
	let showing = state(false);
	const label = computed(() => (start.isKnown ? workspaceLabel(start.hasModes ? start.place : { ...start.place, mode: 'local', worktree: null }) : ''));
	const isNew = computed(() => makesWorktree(start.place));
	const icon = computed(() => (start.hasModes && start.place.mode === 'worktree' ? 'worktree' : 'folder'));
	const checked = computed(() => [isNew ? 'worktree' : 'local']);

	@if (start.hasModes) {
		<menu.root
			radio
			checked={checked}
			open={showing}
			onOpenChange={(next: boolean) => { showing = next; }}
			onChange={(value: string) => {
				showing = false;
				onPick(value === 'worktree' || value === 'previous' ? value : 'local');
				focusMessageBox();
			}}
			class={look === 'row' ? 'w-full' : 'min-w-0 max-w-[48%]'}
		>
			<menu.trigger aria-label={`Workspace: ${label}`} class={look === 'row' ? 'details-row details-split w-full' : 'strip-control'}>
				<GitIcon icon={icon} />
				<span class="min-w-0 flex-1 truncate text-left">{label}</span>
				@if (look === 'row') {
					<svg class="size-4 shrink-0 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
				}
			</menu.trigger>
			<menu.content aria-label="Workspace" data-look={look} data-wide={start.previous ? 'true' : 'false'} class="workspace-menu">
				<div class="workspace-menu-label" aria-hidden="true">Workspace</div>
				<menu.item value="local" class="workspace-menu-item">
					<GitIcon icon={start.place.worktree === null ? 'folder' : 'worktree'} />
					<span class="truncate">{start.place.worktree === null ? 'Current checkout' : 'Current worktree'}</span>
				</menu.item>
				<menu.item value="worktree" class="workspace-menu-item">
					<GitIcon icon="worktree" />
					<span class="truncate">New worktree</span>
				</menu.item>
				@if (start.previous) {
					<menu.item value="previous" class="workspace-menu-item">
						<GitIcon icon="worktree" />
						<span class="shrink-0">Previous worktree</span>
						<span class="ms-auto min-w-0 truncate ps-3 text-xs text-muted-foreground">{start.previous.branch ?? ''}</span>
					</menu.item>
				}
			</menu.content>
		</menu.root>
	} @else {
		<span class={look === 'row' ? 'details-row' : 'strip-control strip-still'}>
			@if (label) {
				<>
					<GitIcon icon="folder" />
					<span class="truncate">{label}</span>
				</>
			}
		</span>
	}
}
