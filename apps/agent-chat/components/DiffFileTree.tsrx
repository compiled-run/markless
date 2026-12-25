import { computed, state } from '@markless/core';
import type { DiffFileRow } from '../lib/diff-session.ts';
import { folderKeys, ROW_HEIGHT, rowsInView, showRow, shownRows, treeKey, treeRows } from '../lib/file-tree.ts';
import { clampWidth, filesLimits, filesWidth, watchRow } from '../lib/panel-width.ts';
import ResizeEdge from './ResizeEdge.tsrx';

// The changed files as folders, beside the diff.
export default function DiffFileTree({ files, title, saved, onPick, onWidth }: { readonly files: readonly DiffFileRow[]; readonly title: string; readonly saved: number; readonly onPick: (key: string) => void; readonly onWidth: (width: number) => void }) @{
	let closed = state([] as readonly string[]);
	let picked = state('');
	let row = state(0);
	let dragged = state(0);
	let active = state(0);
	let view = state({ top: 0, height: 900 });
	const nodes = computed(() => treeRows(files));
	const folders = computed(() => folderKeys(nodes));
	const rows = computed(() => shownRows(nodes, closed));
	const drawn = computed(() => rowsInView(rows, view.top, view.height));
	const isAllClosed = computed(() => folders.length > 0 && folders.every((key) => closed.includes(key)));
	const limits = computed(() => filesLimits(row));
	const width = computed(() => clampWidth(dragged || saved || filesWidth(row), limits));

	<div attach={(node) => watchRow(node, (next) => { row = next.width; })} style={`width: ${dragged || saved ? `${width}px` : 'max(10rem, min(16rem, 40%))'}`} class="relative flex min-h-0 shrink-0 flex-col border-s border-border/60 text-xs">
		<ResizeEdge label="Resize changed files" width={width} limits={limits} onResize={(next) => { dragged = next; }} onSettle={(next) => { dragged = next; onWidth(next); }} />
		<div class="flex h-10 shrink-0 items-center gap-1 border-b border-border/60 px-2 text-muted-foreground">
			<span class="px-1 font-medium text-foreground">Files</span>
			<span class="ms-auto tabular-nums">{files.length}</span>
			@if (folders.length > 0) {
				<button type="button" aria-label={isAllClosed ? 'Expand all folders' : 'Collapse all folders'} title={isAllClosed ? 'Expand all folders' : 'Collapse all folders'} onClick={() => { closed = isAllClosed ? [] : folders; }} class="flex size-6 cursor-pointer items-center justify-center rounded-md outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
					<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={isAllClosed ? 'm7 15 5 5 5-5M7 9l5-5 5 5' : 'm7 20 5-5 5 5M7 4l5 5 5-5'} /></svg>
				</button>
			}
		</div>
		<div
			role="tree"
			tabindex={0}
			aria-label={`${title} files`}
			aria-activedescendant={`changed-file-${active}`}
			class="diff-tree min-h-0 flex-1 overflow-x-hidden overflow-y-auto outline-none"
			onScroll={(event) => {
				const list = event.target as HTMLElement;
				view = { top: list.scrollTop, height: list.clientHeight };
			}}
			onKeyDown={(event) => {
				if (event.altKey || event.ctrlKey || event.metaKey || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End' && event.key !== 'Enter' && event.key !== ' ')) return;
				event.preventDefault();
				const act = treeKey(rows, active, event.key);
				if (act === null) return;
				if (typeof act === 'object') {
					active = act.to;
					showRow(event.target as HTMLElement, act.to);
					return;
				}
				const row = rows.at(active)!;
				if (row.status !== '') {
					picked = row.key;
					onPick(row.key);
				} else closed = closed.includes(row.key) ? closed.filter((each) => each !== row.key) : [...closed, row.key];
			}}
		>
			<div role="none" class="relative m-1.5" style={`height: ${rows.length * ROW_HEIGHT}px`}>
				@for (const row of drawn; key row.key) {
					<div
						role="treeitem"
						id={`changed-file-${row.at}`}
						aria-level={row.level}
						aria-posinset={row.position}
						aria-setsize={row.siblings}
						aria-expanded={row.status === '' ? (row.isOpen ? 'true' : 'false') : null}
						aria-selected={row.key === picked ? 'true' : 'false'}
						aria-description={row.status || null}
						data-status={row.status}
						data-active={row.at === active ? 'true' : 'false'}
						title={row.name}
						style={`top: ${row.at * ROW_HEIGHT}px; padding-inline-start: ${row.level * 0.75 + (row.status === '' ? -0.25 : 0.875)}rem`}
						class="diff-tree-row absolute inset-x-0 flex h-6 cursor-pointer items-center gap-1.5 rounded-md pe-2 hover:bg-foreground/7"
						onClick={() => {
							active = row.at;
							if (row.status !== '') {
								picked = row.key;
								onPick(row.key);
							} else closed = closed.includes(row.key) ? closed.filter((each) => each !== row.key) : [...closed, row.key];
						}}
					>
						@if (row.status === '') {
							<svg class="diff-tree-chevron size-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
						}
						<span class="min-w-0 flex-1 truncate">{row.name}</span>
						@if (row.status !== '') {
							<span aria-hidden="true" class="shrink-0 font-medium">{row.status.slice(0, 1).toUpperCase()}</span>
						}
					</div>
				}
			</div>
		</div>
	</div>
}
