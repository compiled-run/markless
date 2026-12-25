import { state } from '@markless/core';
import { menu } from '@markless/ui';
import type { MarkdownBlock } from '../lib/markdown.ts';
import { copyTable } from '../lib/table-copy.ts';
import CopyIcon from './CopyIcon.tsrx';

// T3's table menu, without its picture of the table.
export default function TableCopy({ block }: { readonly block: MarkdownBlock }) @{
	let copied = state(false);

	<menu.root
		onChange={async (format: string) => {
			if (!(await copyTable(block, format))) return;
			copied = true;
			setTimeout(() => (copied = false), 1200);
		}}
	>
		<menu.trigger aria-label={copied ? 'Copied' : 'Copy table'} title={copied ? 'Copied' : 'Copy table'} class="small-button"><CopyIcon copied={copied} /></menu.trigger>
		<menu.content class="diff-menu table-menu min-w-40 rounded-lg border border-border bg-card p-1 text-sm shadow-menu">
			<menu.item value="markdown" class="diff-menu-item">Copy as Markdown</menu.item>
			<menu.item value="csv" class="diff-menu-item">Copy as CSV</menu.item>
			<menu.item value="html" class="diff-menu-item">Copy as HTML</menu.item>
			<menu.item value="chat" class="diff-menu-item">Copy for chat apps</menu.item>
		</menu.content>
	</menu.root>
}
