import { state } from '@markless/core';
import type { ApprovalPart } from '../lib/requests.ts';

// T3's ApprovalText box: characters a screen would not draw are shown by name, and a note says when the text runs past the box.
export default function ApprovalText({ parts, label, detail, command }: {
	readonly parts: readonly ApprovalPart[];
	readonly label: string;
	readonly detail: 'complete' | 'cut' | 'end';
	readonly command: boolean;
}) @{
	let clipped = state(false);

	<>
		<code
			aria-label={label}
			data-approval-detail={detail}
			data-command={command ? 'true' : 'false'}
			tabindex={0}
			attach={(box) => {
				if (detail === 'end') box.scrollTop = box.scrollHeight;
				const watcher = new ResizeObserver(() => (clipped = box.scrollHeight > box.clientHeight + 1));
				watcher.observe(box);
				return () => watcher.disconnect();
			}}
			class="block max-h-40 min-w-0 overflow-auto font-mono text-xs leading-5 whitespace-pre-wrap text-foreground select-text [overflow-wrap:anywhere] [scrollbar-width:thin] focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:outline-none focus-visible:ring-inset data-[command=false]:font-sans data-[command=false]:text-muted-foreground"
		>
			@for (const part of parts; key part.key) {
				<span data-named={part.named ? 'true' : 'false'} class="data-[named=true]:rounded-xs data-[named=true]:bg-warning-surface data-[named=true]:text-warning-foreground">{part.text}</span>
			}
		</code>
		@if (clipped) {
			<span class="block text-xs text-warning-foreground">Scroll to read all of it.</span>
		}
	</>
}
