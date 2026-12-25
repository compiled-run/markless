import { computed, state } from '@markless/core';
import { diffPanel, scopeOf } from '../lib/diff-panel.tsrx';
import { watchPanel } from '../lib/focus.ts';
import { shortCount } from '../lib/diff-patch.ts';
import { clampWidth, PANEL_WIDTH, panelLimits, watchRow } from '../lib/panel-width.ts';
import BaseRefPicker from './BaseRefPicker.tsrx';
import DiffFileTree from './DiffFileTree.tsrx';
import DiffScopeMenu from './DiffScopeMenu.tsrx';
import ResizeEdge from './ResizeEdge.tsrx';

const BUTTON = 'flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-accent aria-pressed:text-foreground';

// T3's Diff panel: what a turn, a commit or the whole branch changed, file by file.
export default function DiffPanel({ origin, threadId }: { readonly origin: string; readonly threadId: string }) @{
	const diff = diffPanel();
	const view = computed(() => diff.view);
	const scope = computed(() => scopeOf(diff.scopes, threadId, view));
	const hasDiff = computed(() => view.phase === 'ready' && view.raw === '' && view.rows.length > 0);
	let row = state({ width: 0, view: 0 });
	let dragged = state(0);
	const limits = computed(() => panelLimits(row.width, row.view));
	const width = computed(() => clampWidth(dragged || Number(diff.panelWidth) || PANEL_WIDTH, limits));

	<aside aria-label="Changes" data-phase={view.phase} attach={(node) => {
		const stops = [watchPanel(node, () => diff.toggle()), watchRow(node, (next) => { row = next; })];
		return () => stops.forEach((stop) => stop());
	}} style={`--panel-width: ${width}px`} class="diff-panel @container/diff-panel relative flex min-h-0 min-w-0 flex-col border-s border-border bg-background">
		<ResizeEdge label="Resize changes" width={width} limits={limits} onResize={(next) => { dragged = next; }} onSettle={(next) => { dragged = next; diff.savePanelWidth(next); }} />
		<div class="flex min-h-10 shrink-0 items-center justify-between gap-2 border-b border-border/60 px-3 @max-[32rem]/diff-panel:flex-wrap @max-[32rem]/diff-panel:gap-y-0 @max-[32rem]/diff-panel:py-1.5">
			<div class="@container/diff-refs flex min-w-0 flex-1 items-center gap-2 @max-[32rem]/diff-panel:basis-full">
				<DiffScopeMenu
					title={view.title}
					scope={scope}
					turns={view.turns}
					commits={diff.commits}
					commitsNote={diff.commitsNote}
					onPick={(next) => diff.pickScope(next)}
					onOpen={() => diff.listCommits()}
				/>
				@if (scope === 'branch' && view.isRepository) {
					<div class="flex min-w-0 items-center gap-1 text-xs text-muted-foreground" aria-label={`Comparing ${view.head} against ${view.base}`}>
						<span class="max-w-48 min-w-0 truncate @max-[20rem]/diff-refs:hidden" title={`${view.head} → ${view.base}`}>{view.head}</span>
						<span aria-hidden="true" title={`${view.head} → ${view.base}`} class="hidden @max-[20rem]/diff-refs:inline">vs</span>
						<svg class="size-3.5 shrink-0 opacity-70 @max-[20rem]/diff-refs:hidden" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
						<BaseRefPicker base={view.base} refs={diff.refs} note={diff.refsNote} onSearch={(query) => diff.searchRefs(query)} onPick={(ref) => diff.pickBase(ref)} />
					</div>
				}
			</div>
			<div class="flex shrink-0 items-center gap-0.5 @max-[32rem]/diff-panel:ms-auto">
				@if (view.additions + view.deletions > 0) {
					<span role="group" aria-label={`${view.additions} additions, ${view.deletions} deletions`} class="me-1 inline-flex gap-1 font-mono text-2xs tabular-nums">
						<span class="text-diff-addition">{`+${shortCount(view.additions)}`}</span>
						<span class="text-diff-deletion">{`-${shortCount(view.deletions)}`}</span>
					</span>
				}
				<button type="button" aria-label={view.isRefreshing ? 'Refreshing diff' : 'Refresh diff'} title="Refresh diff" onClick={() => diff.refresh()} class={BUTTON}>
					<svg data-spinning={view.isRefreshing ? 'true' : 'false'} class="diff-refresh size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5" /></svg>
				</button>
				@if (view.rows.length > 0) {
					<button type="button" aria-label={view.allFolded ? 'Expand all files' : 'Collapse all files'} title={view.allFolded ? 'Expand all files' : 'Collapse all files'} onClick={() => diff.foldAll()} class={BUTTON}>
						<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={view.allFolded ? 'm7 15 5 5 5-5M7 9l5-5 5 5' : 'm7 20 5-5 5 5M7 4l5 5 5-5'} /></svg>
					</button>
				}
				<div role="group" aria-label="Diff layout" class="flex rounded-md bg-foreground/6 p-0.5">
					<button type="button" aria-label="Stacked diff view" title="Stacked" aria-pressed={diff.layout === 'split' ? 'false' : 'true'} onClick={() => diff.setLayout('stacked')} class="flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-card aria-pressed:text-foreground">
						<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18" /></svg>
					</button>
					<button type="button" aria-label="Split diff view" title="Side by side" aria-pressed={diff.layout === 'split' ? 'true' : 'false'} onClick={() => diff.setLayout('split')} class="flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-card aria-pressed:text-foreground">
						<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M12 3v18" /></svg>
					</button>
				</div>
				<button type="button" aria-label={diff.wrap === 'on' ? 'Disable diff line wrapping' : 'Enable diff line wrapping'} title={diff.wrap === 'on' ? 'Disable line wrapping' : 'Enable line wrapping'} aria-pressed={diff.wrap === 'on' ? 'true' : 'false'} onClick={() => diff.toggleWrap()} class={BUTTON}>
					<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M3 12h15a3 3 0 1 1 0 6h-4M16 16l-2 2 2 2M3 18h7" /></svg>
				</button>
				<button type="button" aria-label={diff.whitespace === 'hidden' ? 'Show whitespace changes' : 'Hide whitespace changes'} title={diff.whitespace === 'hidden' ? 'Show whitespace changes' : 'Hide whitespace changes'} aria-pressed={diff.whitespace === 'hidden' ? 'true' : 'false'} onClick={() => diff.toggleWhitespace()} class={BUTTON}>
					<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 4v16M17 4v16M19 4H9.5a4.5 4.5 0 0 0 0 9H13" /></svg>
				</button>
				@if (view.testFiles > 0) {
					<button type="button" aria-label="Hide test files" title="Hide test files" aria-pressed={diff.tests === 'hidden' ? 'true' : 'false'} onClick={() => diff.toggleTests()} class={BUTTON}>
						<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v2M14 2v6l5 10M10 10l-5 9a2 2 0 0 0 2 3h11M8 2h8M2 2l20 20" /></svg>
					</button>
				}
				@if (view.rows.length > 0) {
					<button type="button" aria-label={diff.fileList === 'open' ? 'Hide file tree' : 'Show file tree'} title={diff.fileList === 'open' ? 'Hide file tree' : 'Show file tree'} aria-pressed={diff.fileList === 'open' ? 'true' : 'false'} onClick={() => diff.toggleFileList()} class={BUTTON}>
						<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v16a2 2 0 0 0 2 2h4M3 9h6M13 5h8v5h-8zM13 16h8v5h-8z" /></svg>
					</button>
				}
				<button type="button" aria-label="Close changes" title="Close" onClick={() => diff.toggle()} class={BUTTON}>
					<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
				</button>
			</div>
		</div>
		@if (view.notice) {
			<p class="shrink-0 border-b border-border/70 bg-muted/40 px-3 py-1.5 text-2xs text-muted-foreground">{view.notice}</p>
		}
		@if (view.raw) {
			<pre class="m-2 min-h-0 flex-1 overflow-auto rounded-md border border-border/70 p-3 font-mono text-2xs leading-relaxed text-muted-foreground">{view.raw}</pre>
		} @else if (view.phase === 'loading') {
			<div role="status" aria-label={view.message} class="diff-loading min-h-0 flex-1 overflow-hidden px-3 py-2"><i></i><i></i><i></i><i></i><i></i></div>
		} @else if (view.phase === 'ready' && view.rows.length === 0) {
			<div class="flex flex-1 items-center justify-center gap-2 px-5 text-xs text-muted-foreground/70">
				<p>{view.testFiles === 1 ? '1 test file hidden' : `${view.testFiles} test files hidden`}</p>
				<button type="button" onClick={() => diff.toggleTests()} class="cursor-pointer underline underline-offset-2">Show test files</button>
			</div>
		} @else if (view.message) {
			<p role="status" class="flex flex-1 items-center justify-center px-5 text-center text-xs text-muted-foreground/70">{view.message}</p>
		}
		<div hidden={!hasDiff} class="relative flex min-h-0 flex-1 overflow-hidden">
			@if (!view.isDrawn) {
				<div role="status" aria-label="Loading changes..." class="diff-loading absolute inset-0 z-10 overflow-hidden bg-background px-3 py-2"><i></i><i></i><i></i><i></i><i></i></div>
			}
			<div attach={(node) => diff.show(node, origin, threadId)} class="diff-render-surface min-h-0 min-w-0 flex-1 overflow-auto outline-none"></div>
			@if (diff.fileList === 'open') {
				<DiffFileTree files={view.rows} title={view.title} saved={Number(diff.filesWidth)} onPick={(key) => diff.reveal(key)} onWidth={(next) => diff.saveFilesWidth(next)} />
			}
		</div>
	</aside>
}
