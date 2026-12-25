import { state } from '@markless/core';
import { copyText } from '../lib/copy-text.ts';

export default function CopyError({ text }: { readonly text: string }) @{
	let copied = state('no');

	<button
		type="button"
		aria-label={copied === 'yes' ? 'Copied' : 'Copy error'}
		onClick={async () => {
			if (await copyText(text)) copied = 'yes';
		}}
		class="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
	>
		<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2" /></svg>
	</button>
}
