import { computed } from '@markless/core';
import { menu } from '@markless/ui';
import { git } from '../lib/git.tsrx';
import Elapsed from './Elapsed.tsrx';
import GitIcon from './GitIcon.tsrx';

// T3's git row: the one action the folder is ready for, the rest in its menu, and progress and result in the same place.
export default function GitActions() @{
	const repo = git();
	const view = computed(() => repo.view);
	const refusal = computed(() => (view.quick.kind === 'hint' ? view.quick.hint : ''));
	const hasMenu = computed(() => view.notice !== '' || view.menu.some((item) => item.reason === ''));

	<div
		role="group"
		aria-label={`Git actions for ${view.folder}`}
		data-running={view.running ? 'true' : 'false'}
		onPointerEnter={() => { if (!hasMenu) repo.refresh(); }}
		onFocusIn={() => { if (!hasMenu) repo.refresh(); }}
		class="details-group git-group relative flex w-full items-stretch rounded-lg"
	>
		@if (view.running) {
			<div role="status" aria-atomic="false" class="details-row min-w-0 flex-1 cursor-default">
				<span class="git-spinner size-4 shrink-0" aria-hidden="true"></span>
				<span class="min-w-0 flex-1 text-left">
					<span class="block truncate">{view.running.label}</span>
					@if (view.running.output) {
						<span title={view.running.output} class="git-output block truncate text-2xs font-normal text-muted-foreground">{view.running.output}</span>
					}
				</span>
				@if (view.running.canCancel) {
					<button type="button" onClick={() => repo.cancel()} class="h-6 shrink-0 cursor-pointer rounded-md px-2 text-xs font-medium text-destructive outline-none hover:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-ring">Cancel</button>
				} @else if (view.running.startedAt > 0) {
					<span class="shrink-0 text-2xs font-normal text-muted-foreground"><Elapsed since={view.running.startedAt} /></span>
				}
			</div>
		} @else {
			<>
				@if (view.done) {
					<div role="status" class="details-row min-w-0 flex-1 cursor-default">
						<svg class="size-4 shrink-0 text-diff-addition" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
						<span class="min-w-0 flex-1 text-left">
							<span class="block truncate">{view.done.title}</span>
							@if (view.done.note) {
								<span title={view.done.note} class="git-output block truncate text-2xs font-normal text-muted-foreground">{view.done.note}</span>
							}
						</span>
					</div>
				} @else {
					<button
						type="button"
						aria-disabled={refusal ? 'true' : undefined}
						aria-describedby={refusal ? 'git-refusal' : undefined}
						onClick={() => { if (!refusal) repo.quick(); }}
						class="details-row min-w-0 flex-1 aria-disabled:cursor-not-allowed aria-disabled:opacity-64"
					>
						<GitIcon icon={view.quick.icon} />
						<span class="truncate">{view.quick.label}</span>
					</button>
				}
				<span aria-hidden="true" class="details-hairline"></span>
				<menu.root
					onChange={(item: string) => repo.pick(item)}
					onOpenChange={(open: boolean) => repo.menu(open)}
					class="flex"
				>
					<menu.trigger aria-label="Git action options" disabled={!hasMenu} class="details-row w-8 justify-center px-0 disabled:cursor-default disabled:opacity-64">
						<svg class="size-4 shrink-0 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
					</menu.trigger>
					<menu.content aria-label="Git action options" class="diff-menu git-menu z-50 rounded-lg border border-border bg-card p-1 text-sm shadow-menu">
						@for (const item of view.menu; key item.id) {
							<menu.item value={item.id} disabled={item.reason !== ''} title={item.reason} class="diff-menu-item aria-disabled:cursor-not-allowed aria-disabled:opacity-64">
								<GitIcon icon={item.icon} />
								<span class="min-w-0 flex-1 truncate">{item.label}</span>
							</menu.item>
						}
						@if (view.notice) {
							<p class="px-2 py-1.5 text-xs text-warning-foreground">{view.notice}</p>
						}
					</menu.content>
				</menu.root>
			</>
		}
		@if (refusal && !view.running && !view.done) {
			<span id="git-refusal" role="tooltip" class="git-refusal">{refusal}</span>
		}
	</div>
}
