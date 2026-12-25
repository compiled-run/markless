import type { GitIcon as IconName } from '../lib/git-rules.ts';

export default function GitIcon({ icon }: { readonly icon: IconName | 'branch' | 'changes' | 'init' | 'folder' | 'worktree' }) @{
	<svg class="size-4 shrink-0 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		@switch (icon) {
			@case 'commit': {
				<path d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0M3 12h6M15 12h6" />
			}
			@case 'push': {
				<path d="M12 13v8M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2M8 17l4-4 4 4" />
			}
			@case 'pull': {
				<path d="M12 13v8l-4-4M12 21l4-4M4.4 15.3A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.4 8.3" />
			}
			@case 'request': {
				<path d="M21 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0M13 6h3a2 2 0 0 1 2 2v7M6 9v12" />
			}
			@case 'branch': {
				<path d="M6 3v12M21 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M18 9a9 9 0 0 1-9 9" />
			}
			@case 'changes': {
				<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7zM9 10h6M12 13V7M9 17h6" />
			}
			@case 'init': {
				<path d="M6 3v12M21 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M15 6a9 9 0 0 0-9 9M18 15v6M21 18h-6" />
			}
			@case 'folder': {
				<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
			}
			@case 'worktree': {
				<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2ZM14 13a2 2 0 1 1-4 0 2 2 0 0 1 4 0M14 13h3M7 13h3" />
			}
			@default: {
				<path d="M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 16v-4M12 8h.01" />
			}
		}
	</svg>
}
