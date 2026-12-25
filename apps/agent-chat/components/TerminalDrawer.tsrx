import { computed, state } from '@markless/core';
import { clampHeight, watchTallest } from '../lib/drawer-height.ts';
import { labelWithKeys } from '../lib/terminal-keys.ts';
import { terminals } from '../lib/terminals.tsrx';
import TerminalButtons from './TerminalButtons.tsrx';
import TerminalPane from './TerminalPane.tsrx';

const GROUP_ICONS = {
	Single: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2',
	'Side by side': 'M8 19H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3M16 5h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-3M12 4v16',
	Stacked: 'M5 8V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M19 16v3a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-3M4 12h16',
};

// The thread's terminals under the conversation. Closed, it stays on the page, so opening it again shows it as it was.
export default function TerminalDrawer() @{
	const drawer = terminals();
	const view = computed(() => drawer.view);
	const drag = state({ isOn: false, y: 0, from: 0, height: 0 });
	let tallest = state(Number.MAX_SAFE_INTEGER);
	const height = computed(() => clampHeight(drag.isOn ? drag.height : view.height, tallest));
	const tracks = computed(() => `grid-template-${view.direction === 'stacked' ? 'rows' : 'columns'}: repeat(${view.panes.length}, minmax(0, 1fr))`);

	<aside aria-label="Terminal" hidden={!view.isOpen} style={`height: ${height}px`} attach={(node) => watchTallest(node, (next) => { tallest = next; })} class="terminal-drawer relative z-45 min-w-0 shrink-0 flex-col overflow-hidden border-t border-foreground/17 bg-background">
		<div
			data-dragging={drag.isOn ? 'true' : 'false'}
			class="absolute inset-x-0 top-0 z-20 h-1.5 cursor-row-resize touch-none any-pointer-coarse:h-4"
			onPointerDown={(event) => {
				if (event.button !== 0) return;
				event.preventDefault();
				(event.target as HTMLElement).setPointerCapture(event.pointerId);
				drag.y = event.clientY;
				drag.from = height;
				drag.height = height;
				drag.isOn = true;
			}}
			onPointerMove={(event) => {
				if (drag.isOn) drag.height = clampHeight(drag.from + drag.y - event.clientY, tallest);
			}}
			onPointerUp={() => {
				if (!drag.isOn) return;
				if (drag.height !== drag.from) drawer.resize(drag.height);
				drag.isOn = false;
			}}
			onPointerCancel={() => {
				drag.isOn = false;
			}}
		></div>
		@if (view.count === 0) {
			<div class="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 py-6 text-center text-sm text-muted-foreground">
				<TerminalButtons look="floating" />
				<p>No terminal sessions for this thread yet.</p>
				<button type="button" disabled={!view.mayOperate} onClick={() => drawer.run('new')} class="h-7 cursor-pointer rounded-md border border-border bg-card px-2 text-sm font-medium text-foreground shadow-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-64 sm:h-6 sm:text-xs">{labelWithKeys('New Terminal', 'new')}</button>
			</div>
		} @else {
			<div class="flex h-full min-h-0 gap-1.5">
				@if (view.count === 1) {
					<TerminalButtons look="floating" />
				}
				<div style={tracks} data-split={view.direction} class="terminal-panes grid h-full min-w-0 flex-1 overflow-hidden">
					@for (const pane of view.panes; key pane.id) {
						<TerminalPane id={pane.id} label={pane.label} isActive={pane.isActive} mayOperate={pane.mayClose} />
					}
				</div>
				@if (view.count > 1) {
					<div class="flex w-36 min-w-36 flex-col border border-border/70 bg-muted/10">
						<TerminalButtons look="list" />
						<ul aria-label="Terminals" class="m-0 min-h-0 flex-1 list-none overflow-y-auto px-1 py-1">
							@for (const group of view.groups; key group.id) {
								<li class="pb-0.5">
									<button type="button" data-active={group.isActive ? 'true' : 'false'} onClick={() => drawer.activate(group.goesTo)} class="flex h-[22px] w-full cursor-pointer items-center gap-1 rounded px-1.5 text-2xs text-muted-foreground outline-none hover:bg-accent/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[active=true]:bg-accent/50 data-[active=true]:text-foreground">
										<svg class="size-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={GROUP_ICONS[group.name]} /></svg>
										<span class="min-w-0 flex-1 truncate text-start">{group.name}</span>
										<span class="text-[0.625rem] text-muted-foreground/70 tabular-nums">{group.rows.length}</span>
									</button>
									<ul class="m-0 flex list-none flex-col gap-0.5 p-0">
										@for (const row of group.rows; key row.id) {
											<li data-active={row.isActive ? 'true' : 'false'} class="group/tab flex h-6 w-full items-center gap-0.5 rounded-md ps-1.5 text-xs text-muted-foreground hover:bg-accent/60 hover:text-foreground data-[active=true]:bg-accent data-[active=true]:text-foreground">
												<button type="button" aria-label={row.closeLabel} title={row.closeLabel} disabled={!row.mayClose} onClick={() => drawer.askToClose(row.id)} class="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none">
													<svg class="size-3 group-focus-within/tab:hidden group-hover/tab:hidden" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 11 2-2-2-2M11 13h4M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2" /></svg>
													<svg class="hidden size-3 group-focus-within/tab:block group-hover/tab:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
												</button>
												<button type="button" aria-pressed={row.isActive ? 'true' : 'false'} onClick={() => drawer.activate(row.id)} class="min-w-0 flex-1 cursor-pointer self-stretch truncate rounded-md pe-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring">{row.label}</button>
											</li>
										}
									</ul>
								</li>
							}
						</ul>
					</div>
				}
			</div>
		}
		<style>
			.terminal-drawer { display: flex; }
			.terminal-drawer[hidden] { display: none; }
		</style>
	</aside>
}
