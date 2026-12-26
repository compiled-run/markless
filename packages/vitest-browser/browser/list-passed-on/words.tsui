type Say = (word: string) => void;

export function Words({ words, onSay }: { readonly words: readonly string[]; readonly onSay: Say }) @{
	<p>@for (const word of words; key word) { <button data-word={word} onClick={() => onSay(word)}>{word}</button> }</p>
}

export function Framed({ words, onSay }: { readonly words: readonly string[]; readonly onSay: Say }) @{
	<section><Words words={words} onSay={onSay} /></section>
}
