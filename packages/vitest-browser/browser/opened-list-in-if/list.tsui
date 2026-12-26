import { computed, state } from '@markless/core';

/** Its `@if` stays open while its list loses and gains rows. */
export function List({ words }: { words: string[] }) @{
	let gone = state('');
	const shown = computed(() => words.filter((word) => word !== gone));
	<div>
		<button type="button" data-drop="" onClick={() => (gone = 'koala')}>Drop</button>
		<button type="button" data-back="" onClick={() => (gone = '')}>Back</button>
		@if (shown.length) {
			<ul>@for (const word of shown; key word) { <li>{word}</li> }</ul>
		}
	</div>
}
