import { computed } from '@markless/core';
import { terminals } from '../lib/terminals.tsrx';
import { MOST_IN_GROUP } from '../lib/terminal-layout.ts';
import { labelWithKeys, type TerminalCommand } from '../lib/terminal-keys.ts';

const splitLabel = (label: string, command: TerminalCommand, isFull: boolean) => (isFull ? `${label} (max ${MOST_IN_GROUP} per group)` : labelWithKeys(label, command));

// Over the corner of a single terminal, or above the list when there are more.
export default function TerminalButtons({ look }: { readonly look: 'floating' | 'list' }) @{
	const drawer = terminals();
	const view = computed(() => drawer.view);
	const beside = computed(() => splitLabel('Split Terminal Horizontally', 'beside', view.isFull));
	const stacked = computed(() => splitLabel('Split Terminal Vertically', 'stacked', view.isFull));
	const maySplit = computed(() => view.mayOperate && !view.isFull);

	<div role="group" aria-label="Terminal actions" data-look={look} class="terminal-buttons">
		@if (view.count > 0) {
			<>
				<button type="button" aria-label={beside} title={beside} aria-disabled={maySplit ? 'false' : 'true'} onClick={() => drawer.run('beside')}>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 19H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3M16 5h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-3M12 4v16" /></svg>
				</button>
				<button type="button" aria-label={stacked} title={stacked} aria-disabled={maySplit ? 'false' : 'true'} onClick={() => drawer.run('stacked')}>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M19 16v3a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-3M4 12h16" /></svg>
				</button>
				<button type="button" aria-label={labelWithKeys('New Terminal', 'new')} title={labelWithKeys('New Terminal', 'new')} aria-disabled={view.mayOperate ? 'false' : 'true'} onClick={() => drawer.run('new')}>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg>
				</button>
				<button type="button" aria-label={labelWithKeys('Close Terminal', 'close')} title={labelWithKeys('Close Terminal', 'close')} aria-disabled={view.mayOperate ? 'false' : 'true'} onClick={() => drawer.run('close')}>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6" /></svg>
				</button>
			</>
		}
		<button type="button" aria-label={labelWithKeys('Hide Terminal', 'toggle')} title={labelWithKeys('Hide Terminal', 'toggle')} onClick={() => drawer.run('toggle')}>
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
		</button>
		<style>
			.terminal-buttons { display: inline-flex; align-items: center; pointer-events: auto; background: var(--background); }
			.terminal-buttons[data-look='floating'] { position: absolute; inset-block-start: 0.5rem; inset-inline-end: 0.5rem; z-index: 21; overflow: hidden; border: 1px solid color-mix(in srgb, var(--border) 80%, transparent); border-radius: 0.375rem; box-shadow: 0 1px 2px rgb(0 0 0 / 5%); }
			.terminal-buttons[data-look='list'] { position: relative; z-index: 30; justify-content: flex-end; height: 22px; border-block-end: 1px solid color-mix(in srgb, var(--border) 70%, transparent); }
			button { position: relative; display: inline-flex; align-items: center; height: 100%; padding: 0.25rem; cursor: pointer; color: color-mix(in srgb, var(--foreground) 90%, transparent); outline: none; transition: background-color 150ms; }
			button:hover { background: var(--accent); }
			button:focus-visible { box-shadow: inset 0 0 0 2px var(--ring); }
			button[aria-disabled='true'] { cursor: not-allowed; opacity: 0.64; background: none; }
			button + button::before { content: ''; position: absolute; inset-inline-start: 0; inset-block: 0.1875rem; width: 1px; background: color-mix(in srgb, var(--border) 80%, transparent); }
			svg { width: 0.8125rem; height: 0.8125rem; }
		</style>
	</div>
}
