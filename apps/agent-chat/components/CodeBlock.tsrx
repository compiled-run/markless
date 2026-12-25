import { state } from '@markless/core';
import type { MarkdownBlock } from '../lib/markdown.ts';
import CopyButton from './CopyButton.tsrx';

// T3's MarkdownCodeBlock: the file or language, line wrap, copy, and the code in colour.
export default function CodeBlock({ block }: { readonly block: MarkdownBlock }) @{
	let wrapped = state(true);

	<div data-language={block.language} data-wrap={wrapped ? 'true' : 'false'} class="code-block">
		<div class="code-head">
			<span class="inline-flex min-w-0 items-center gap-1.5 font-mono text-2xs">
				<svg hidden={block.icon === ''} role="img" aria-label={`Language: ${block.language}`} class="size-3.5 shrink-0" style={`color: ${block.iconColor || 'inherit'}`}><use href={block.icon} /></svg>
				<span class="truncate">{block.title || (block.icon ? '' : block.language)}</span>
			</span>
			<span role="toolbar" aria-label="Code block actions" class="flex items-center gap-0.5">
				<button type="button" aria-pressed={wrapped ? 'true' : 'false'} aria-label={wrapped ? 'Disable line wrap' : 'Wrap lines'} title={wrapped ? 'Disable line wrap' : 'Wrap lines'} onClick={() => (wrapped = !wrapped)} class="small-button">
					<svg class="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 16-3 3 3 3M3 12h14.5a1 1 0 0 1 0 7H13M3 19h6M3 5h18" /></svg>
				</button>
				<CopyButton label="Copy code" text={block.code} />
			</span>
		</div>
		<pre tabindex={0}><code>
			@for (const run of block.codeRuns; key run.key) {
				<span style={`color: ${run.color || 'inherit'}`}>{run.text}</span>
			}
		</code></pre>
	</div>
}
