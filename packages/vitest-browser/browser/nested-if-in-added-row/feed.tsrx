import { log } from './log.tsrx';

type Item = { readonly id: string; readonly open: boolean; readonly words: readonly string[] };

function Card({ item }: { readonly item: Item }) @{
	const said = log();
	<li data-card={item.id}>
		@if (item.open) {
			<div>
				<button data-press="plain" onClick={() => said.say('plain ' + item.id)}>plain</button>
				@for (const word of item.words; key word) { <button data-press={word} onClick={() => said.say(word)}>{word}</button> }
				@if (item.words.length > 1) {
					<p>
						<button data-press="inner" onClick={() => said.say('inner ' + item.id)}>inner</button>
						@for (const word of item.words; key word) { <button data-press={'inner-' + word} onClick={() => said.say('inner-' + word)}>{word}</button> }
					</p>
				}
			</div>
		}
	</li>
}

export function Feed({ items }: { readonly items: readonly Item[] }) @{
	<ul>@for (const item of items; key item.id) { <Card item={item} /> }</ul>
}
