import { computed, state } from '@markless/core';

const any = (list: string[]) => list.length > 0;

export function Words({ words, note }: { words: string[]; note: string }) @{
	let gone = state(0);
	const shown = computed(() => words.slice(gone));
	<div>
		<button type="button" data-drop="" onClick={() => gone++}>Drop</button>
		<p data-count="" class={note || any(shown) ? 'full' : 'bare'}>{shown.length}</p>
	</div>
}

/** Hands a prop of its own on, so <Words> reads the prop by what each use passes. */
export function NotedWords({ note }: { note: string }) @{
	<Words words={['panda']} note={note} />
}
