import type { SetupStage } from '../lib/worktree-setup.ts';

// Lucide's drawings (ISC) for how far a step is.
export default function SetupIcon({ status }: { readonly status: SetupStage['status'] }) @{
	<svg class={status === 'running' ? 'size-4 shrink-0 animate-spin' : 'size-4 shrink-0'} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		@switch (status) {
			@case 'done': {
				<path d="M20 6 9 17l-5-5" />
			}
			@case 'running': {
				<path d="M21 12a9 9 0 1 1-6.219-8.56" />
			}
			@case 'failed': {
				<path d="M18 6 6 18M6 6l12 12" />
			}
			@case 'warning': {
				<path d="M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 8v4M12 16h.01" />
			}
			@case 'skipped': {
				<path d="M5 12h14" />
			}
			@default: {
				<path d="M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0" />
			}
		}
	</svg>
}
