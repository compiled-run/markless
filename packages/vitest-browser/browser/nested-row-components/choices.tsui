import { state } from '@markless/core';

type Say = (said: string) => void;
type Given = { readonly id: string; readonly words: readonly string[]; readonly onSay: Say };

export function Choices({ id, words, onSay }: Given) @{
	const own = state({ last: '' });
	<p>
		@for (const row of words; key row) {
			<button data-choice={id + '-' + row} onClick={() => { own.last = row; onSay(id + ':' + row); }}>{row}</button>
		}
		<i data-last>{own.last}</i>
	</p>
}

function Press({ name, onPress }: { readonly name: string; readonly onPress: () => void }) @{
	<button data-choice={name} onClick={() => onPress()}>{name}</button>
}

export function Pressed({ id, words, onSay }: Given) @{
	const own = state({ last: '' });
	<p>
		@for (const row of words; key row) { <Press name={id + '-' + row} onPress={() => { own.last = row; onSay(id + ':' + row); }} /> }
		<i data-last>{own.last}</i>
	</p>
}

export function Told({ id, words, onSay }: Given) @{
	<p>@for (const word of words; key word) { <button data-choice={id + '-' + word} onClick={() => onSay(word)}>{word}</button> }</p>
}

export function Passed({ name, words, onSay, onTold }: { readonly name: string; readonly words: readonly string[]; readonly onSay: Say; readonly onTold: Say }) @{
	<section><Choices id={name} words={words} onSay={onSay} /><Pressed id={name} words={words} onSay={onSay} /><Told id={name} words={words} onSay={onTold} /></section>
}
