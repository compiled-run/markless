import type { AddIcon as IconName } from '../lib/add-project.ts';

export default function AddIcon({ icon }: { readonly icon: IconName | 'back' }) @{
	<svg class="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		@switch (icon) {
			@case 'new': {
				<path d="M18 19a5 5 0 0 1-5-5v8M9 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v5M15 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0M22 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0" />
			}
			@case 'folder-plus': {
				<path d="M12 10v6M9 13h6M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
			}
			@case 'folder': {
				<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
			}
			@case 'up': {
				<path d="M14 9 9 4 4 9M20 20h-7a4 4 0 0 1-4-4V4" />
			}
			@case 'link': {
				<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
			}
			@case 'host': {
				<path d="M6 3v12M21 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M18 9a9 9 0 0 1-9 9" />
			}
			@case 'back': {
				<path d="m12 19-7-7 7-7M19 12H5" />
			}
		}
	</svg>
}
