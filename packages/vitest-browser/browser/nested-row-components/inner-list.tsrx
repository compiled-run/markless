import { state } from '@markless/core';
import { Choices, Passed, Pressed, Told } from './choices.tsrx';

function Here({ id, onSay }: { readonly id: string; readonly onSay: (said: string) => void }) @{
	<p>@for (const row of ['yes', 'no']; key row) { <button data-choice={id + '-' + row} onClick={() => onSay(id + ':' + row)}>{row}</button> }</p>
}

export default function InnerListPage() @{
	let rows = state([{ id: 'a' }, { id: 'b' }]);
	const words = state(['yes', 'no']);
	const log = state({ said: '' });
	const say = (said: string) => (log.said = said);
	<div>
		<button data-add onClick={() => (rows = [...rows, { id: 'c' }])}>add</button>
		<button data-clear onClick={() => (log.said = '')}>clear</button>
		<output>{log.said}</output>
		<ul>@for (const row of rows; key row.id) { <li><Choices id={row.id} words={words} onSay={(said: string) => say(said)} /></li> }</ul>
		<ul>@for (const row of rows; key row.id) { <li><Pressed id={row.id} words={words} onSay={(said: string) => say(said)} /></li> }</ul>
		<ul>@for (const row of rows; key row.id) { <li><Told id={row.id} words={words} onSay={(word: string) => say(row.id + ':' + word)} /></li> }</ul>
		<ul>@for (const row of rows; key row.id) { <li><Here id={row.id} onSay={(said: string) => say(said)} /></li> }</ul>
		<ul>@for (const row of rows; key row.id) { <li><Passed name={row.id} words={words} onSay={(said: string) => say(said)} onTold={(word: string) => say(row.id + ':' + word)} /></li> }</ul>
		<ul>@for (const each of [{ id: 'd' }, { id: 'e' }]; key each.id) { <li><Choices id={each.id} words={words} onSay={(said: string) => say(said)} /></li> }</ul>
	</div>
}
