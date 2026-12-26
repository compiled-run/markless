import { computed, state } from '@markless/core';

function Words({ words, note }: { words: string[]; note: string }) @{
	let gone = state(0);
	const shown = computed(() => words.slice(gone));
	<div>
		<button type="button" data-drop="" onClick={() => gone++}>Drop</button>
		<p data-count="" class={note || shown.length ? 'full' : 'bare'}>{shown.length}</p>
	</div>
}

function PandaWords() @{
	<Words words={['panda']} note="" />
}

export { PandaWords, Words };
