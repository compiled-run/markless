import { computed } from '@markless/core';

export type Entry = { readonly id: number; readonly kind: string; readonly notes: string[]; readonly tags: string[] };

function noteLines(entry: Entry): string[] {
	return entry.notes.map((note) => `${entry.id}-${note}`);
}

export default function History({ entries }: { readonly entries: readonly Entry[] }) @{
	const newestFirst = computed(() => [...entries].toReversed());
	<ol>
		@for (const entry of newestFirst; key entry.id) {
			<li data-job={entry.id}>
				@switch (entry.kind) {
					@case 'detail': {
						<div>
							<ul class="notes">
								@for (const line of noteLines(entry); key line) {
									<li data-key={line}>{line}</li>
								}
							</ul>
							<ul class="tags">
								@for (const tag of entry.tags; key tag) {
									<li data-key={tag}>{tag}</li>
								}
							</ul>
						</div>
					}
					@default: {
						<p>plain</p>
					}
				}
			</li>
		}
	</ol>
}
