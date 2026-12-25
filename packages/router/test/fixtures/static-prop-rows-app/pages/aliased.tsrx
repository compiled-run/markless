import { state } from '@markless/core';
import { Roll as OtherRoll } from '../components/roll.tsrx';

function Entry({ word }: { readonly word: string }) @{
	<li>page {word}</li>;
}

function Roll() @{
	let words = state(['own']);

	<section data-own>
		<button data-grow onClick={() => (words = [...words, `own${words.length}`])}>grow</button>
		<ul>
			@for (const word of words; key word) {
				<Entry word={word} />;
			}
		</ul>
	</section>;
}

export default function Aliased() @{
	let open = state(false);

	<main data-page="aliased">
		<button data-flip onClick={() => (open = !open)}>flip</button>
		<OtherRoll />
		@if (open) {
			<OtherRoll />;
		} @else {
			<Roll />;
		}
	</main>;
}
