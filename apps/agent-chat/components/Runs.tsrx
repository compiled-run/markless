import type { MarkdownRun } from '../lib/markdown.ts';

export default function Runs({ runs }: { readonly runs: readonly MarkdownRun[] }) @{
	<span>
	@for (const run of runs; key run.key) {
		@if (run.href) {
			<a href={run.href} target="_blank" rel="noreferrer" data-b={run.bold} data-i={run.italic} data-s={run.struck}>{run.text}</a>
		} @else if (run.code) {
			<code>{run.text}</code>
		} @else {
			<span data-b={run.bold} data-i={run.italic} data-s={run.struck} data-keep={run.keepsBlanks}>{run.text}</span>
		}
	}
	</span>
}
