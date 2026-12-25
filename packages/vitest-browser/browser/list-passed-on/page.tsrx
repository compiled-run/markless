import { state } from '@markless/core';
import { Framed, Words } from './words.tsrx';

const words = ['yes', 'no'];

function Twice({ list, onSay }: { readonly list: readonly string[]; readonly onSay: (word: string) => void }) @{
	<div><Framed words={list} onSay={onSay} /></div>
}

function Beside({ list, onSay }: { readonly list: readonly string[]; readonly onSay: (word: string) => void }) @{
	<div><Words words={list} onSay={onSay} /></div>
}

export default function ListPassedOnPage() @{
	const log = state({ said: '' });
	<main>
		<output>{log.said}</output>
		<Words words={words} onSay={(word: string) => (log.said = '1 ' + word)} />
		<Framed words={words} onSay={(word: string) => (log.said = '2 ' + word)} />
		<Beside list={words} onSay={(word: string) => (log.said = '3 ' + word)} />
		<Twice list={words} onSay={(word: string) => (log.said = '4 ' + word)} />
	</main>
}
