import type { MarkdownBlock } from '../lib/markdown.ts';
import CodeBlock from './CodeBlock.tsrx';
import Runs from './Runs.tsrx';
import TableCopy from './TableCopy.tsrx';

export default function Markdown({ blocks }: { readonly blocks: readonly MarkdownBlock[] }) @{
	<div class="chat-markdown">
		@for (const block of blocks; key block.key) {
			// The element around the @switch is needed: a row that is only an @switch may hold no component.
			<div data-md={block.kind} data-level={block.level} data-gap={block.gap} style={`margin-inline-start: ${block.indent}rem; list-style-type: ${block.marker || 'none'}`}>
				@switch (block.kind) {
					@case 'pre': {
						<CodeBlock block={block} />
					}
					@case 'table': {
						<div>
							<div class="overflow-x-auto">
								<table>
									<thead>
										<tr>
											@for (const cell of block.head; key cell.key) {
												<th><Runs runs={cell.runs} /></th>
											}
										</tr>
									</thead>
									<tbody>
										@for (const row of block.rows; key row.key) {
											<tr>
												@for (const cell of row.cells; key cell.key) {
													<td><Runs runs={cell.runs} /></td>
												}
											</tr>
										}
									</tbody>
								</table>
							</div>
							<div class="mt-0.5 -mx-1 flex justify-end"><TableCopy block={block} /></div>
						</div>
					}
					@case 'hr': {
						<hr />
					}
					@case 'heading': {
						<div role="heading" aria-level={Math.min(block.level + 3, 6)}><Runs runs={block.runs} /></div>
					}
					@default: {
						<p>
							@if (block.task !== 'none') {
								<input type="checkbox" disabled checked={block.task === 'done'} />
							}
							<Runs runs={block.runs} />
						</p>
					}
				}
			</div>
		}
	</div>
}
