import { computed, state } from '@markless/core';

type Group = { name: string; words: string[] };
const byLength = (words: string[]): Group[] =>
	[5, 6].map((length) => ({ name: `of ${length}`, words: words.filter((word) => word.length === length) })).filter((group) => group.words.length > 0);

/** Starts with nothing to show; its rows hold rows. */
export function Groups({ words }: { words: string[] }) @{
	let taken = state(0);
	let pressed = state('');
	const groups = computed(() => byLength(words.slice(0, taken)));
	<div>
		<button type="button" data-take="" onClick={() => taken++}>Take</button>
		<button type="button" data-none="" onClick={() => (taken = 0)}>None</button>
		<p data-pressed="">{pressed}</p>
		@if (groups.length) {
			<ul>
				@for (const group of groups; key group.name) {
					<li data-group={group.name}>
						@for (const word of group.words; key word) {
							<button type="button" data-word="" onClick={() => (pressed = word)}>{word}</button>
						}
					</li>
				}
			</ul>
		} @else {
			<p data-empty="">nothing</p>
		}
	</div>
}
