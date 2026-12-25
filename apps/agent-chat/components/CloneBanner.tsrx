import { navigate } from '@markless/router';
import { cloning } from '../lib/cloning.tsrx';

// T3's composer banner for a project whose repository is not there yet.
export default function CloneBanner() @{
	const clone = cloning();

	<>
		@if (clone.view.phase !== 'none') {
			<div role={clone.view.phase === 'failed' ? 'alert' : 'status'} data-phase={clone.view.phase} class="clone-banner">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5" /></svg>
				<p class="flex min-w-0 flex-1 items-baseline gap-1">
					<span class="shrink-0 truncate font-medium text-foreground">{clone.view.title}</span>
					<span class="min-w-0 truncate text-muted-foreground" title={clone.view.note}>{clone.view.note}</span>
				</p>
				@if (clone.view.phase === 'running') {
					<button type="button" onClick={() => void clone.act('cancel')}>Cancel</button>
				} @else {
					<>
						<button type="button" onClick={async () => { if (await clone.act('remove')) navigate('/', { replace: true }); }}>Remove project</button>
						<button type="button" onClick={() => void clone.act('retry')}>Retry</button>
					</>
				}
			</div>
		}
		<style>
			.clone-banner {
				display: flex;
				align-items: center;
				gap: 0.25rem;
				width: 100%;
				max-width: var(--chat-content-max-width);
				min-height: 2.125rem;
				margin: 0.75rem auto 0;
				padding: 0.25rem;
				border: 1px solid color-mix(in srgb, var(--foreground) 8%, transparent);
				border-radius: 1rem;
				background: var(--card);
				box-shadow: 0 1px 2px rgb(0 0 0 / 5%);
				font-size: 0.75rem;
				line-height: 1rem;
				transition: opacity 0.15s ease-out;
				@starting-style {
					opacity: 0;
				}
			}
			.clone-banner[data-phase='cancelled'] {
				border-color: color-mix(in srgb, var(--warning) 28%, transparent);
				background: color-mix(in srgb, var(--warning) 8%, var(--card));
			}
			.clone-banner[data-phase='failed'] {
				border-color: color-mix(in srgb, var(--destructive) 32%, transparent);
				background: color-mix(in srgb, var(--destructive) 8%, var(--card));
			}
			.clone-banner svg {
				width: 0.75rem;
				height: 0.75rem;
				margin-inline: 0.375rem;
				flex-shrink: 0;
				color: var(--muted-foreground);
			}
			.clone-banner[data-phase='cancelled'] svg {
				color: var(--warning-foreground);
			}
			.clone-banner[data-phase='failed'] svg {
				color: var(--destructive);
			}
			.clone-banner button {
				height: 1.5rem;
				flex-shrink: 0;
				padding-inline: 0.5rem;
				border-radius: 0.5rem;
				font-weight: 500;
				color: var(--foreground);
				cursor: pointer;
				outline: none;
			}
			.clone-banner button:hover {
				background: var(--accent);
			}
			.clone-banner button:focus-visible {
				box-shadow: 0 0 0 2px var(--ring);
			}
			/* The message box stays where it is when this comes or goes. */
			@media (min-width: 768px) {
				.clone-banner {
					margin-block-end: -2.875rem;
				}
			}
			@media (prefers-reduced-motion: reduce) {
				.clone-banner {
					transition: none;
				}
			}
		</style>
	</>
}
