import { computed, state } from '@markless/core';
import { mark } from './mark.ts';

type Word = { readonly word: string; readonly id: string };

export function Counted({ word, id }: Word) @{
	let count = state(0);
	const label = computed(() => `${word} ${count}`);
	<p data-id={id} attach={mark(label)}><button data-more={id} onClick={() => count++}>{label}</button></p>
}

export function Loud({ word, id }: Word) @{
	const label = computed(() => word.toUpperCase());
	<p data-id={id} attach={mark(label)}>{label}</p>
}

export function Stored({ id }: { readonly id: string }) @{
	let label = state('stored');
	<p data-id={id} attach={mark(label)}><button data-more={id} onClick={() => (label += '!')}>{label}</button></p>
}

export function Given({ label, id }: { readonly label: string; readonly id: string }) @{
	<p data-id={id} attach={mark(label)}>{label}</p>
}

export function Renamed({ title: label, id }: { readonly title: string; readonly id: string }) @{
	<p data-id={id} attach={mark(label)}>{label}</p>
}

export function Opened({ word, id }: Word) @{
	let open = state(false);
	const label = computed(() => `open ${word}`);
	<div>
		<button data-more={id} onClick={() => (open = true)}>open</button>
		@if (open) {
			<p data-id={id} attach={mark(label)}>{label}</p>
		}
	</div>
}

export function Listed({ words, id }: { readonly words: readonly string[]; readonly id: string }) @{
	let count = state(0);
	const label = computed(() => `list ${count}`);
	<ul>
		<li><button data-more={id} onClick={() => count++}>more</button></li>
		@for (const word of words; key word) {
			<li data-id={`${id}-${word}`} attach={mark(label)}>{word}</li>
		}
	</ul>
}

export function Last({ id }: { readonly id: string }) @{
	const label = computed(() => 'last');
	<p data-id={id} attach={mark(label)}>{label}</p>
}
