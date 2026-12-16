import { computed, state } from '@markless/core';
import Candidates from './candidates.tsrx';
import { candidateLines, entryTitle, formatTime, type Entry } from '../src/history.ts';

export default function Timeline({ entries }: { readonly entries: readonly Entry[] }) @{
	let older = state<Entry[]>([]);
	const newestFirst = computed(() => [...entries.toReversed(), ...older]);
	<section>
		<ol data-timeline>
			@for (const entry of newestFirst; key entry.id) {
				<li data-entry={entry.id}>
					<strong>{entryTitle(entry)}</strong>
					<time datetime={entry.createdAt.toISOString()}>{formatTime(entry.createdAt)}</time>
					@switch (entry.kind) {
						@case 'decision': {
							<div>
								<p>{entryTitle(entry)}</p>
								<ul data-list="switch">
									@for (const line of candidateLines(entry); key line) {
										<li data-key={line}>{line}</li>
									}
								</ul>
								<ul data-list="path">
									@for (const tag of entry.tags; key tag) {
										<li data-key={tag}>{tag}</li>
									}
								</ul>
							</div>
						}
						@default: {
							<p>{formatTime(entry.createdAt)}</p>
						}
					}
					<ul data-list="row">
						@for (const line of candidateLines(entry); key line) {
							<li data-key={line}>{line}</li>
						}
					</ul>
					@if (entry.kind === 'decision') {
						<ul data-list="if">
							@for (const line of candidateLines(entry); key line) {
								<li data-key={line}>{line}</li>
							}
						</ul>
					}
					<Candidates entry={entry} />
					<ul data-list="joined">
						@for (const candidate of entry.candidates.filter((each) => each.cents > 0); key `${candidate.vendor}:${candidate.cents}`) {
							<li data-key={`${entry.id}-${candidate.vendor}`}>{candidate.vendor}</li>
						}
					</ul>
					<ul data-list="attach">
						@for (const line of candidateLines(entry); key line) {
							<li data-key={line} attach={(element) => element.setAttribute('data-attached', '')}>{line}</li>
						}
					</ul>
				</li>
			} @empty {
				<li>Nothing yet.</li>
			}
		</ol>
	</section>
}
