import { computed, state } from '@markless/core';
import { showOptions } from './format.ts';

const stamp = () => 'at 5';

function Step({ step = 1 }: { readonly step?: number }) @{
	let own = state(0);
	const next = computed(() => own + step);
	<button data-step onClick={() => { own++; }}>{next}</button>
}

function Tagged({ tag = 'x' }: { readonly tag?: string }) @{
	let own = state(0);
	const next = computed(() => tag + own);
	<button data-tagged onClick={() => { own++; }}>{next}</button>
}

function Plain({ tag }: { readonly tag: string }) @{
	let own = state(0);
	const next = computed(() => tag + own);
	<button data-plain onClick={() => { own++; }}>{next}</button>
}

function Pick({ tag, onPick }: { readonly tag: unknown; readonly onPick: (value: string) => void }) @{
	let own = state(0);
	const next = computed(() => String(tag) + own);
	<button data-pick onClick={() => { own++; onPick(next); }}>{next}</button>
}

export default function PropUses() @{
	let hits = state(0);
	let last = state('none');
	const now = stamp();
	<main>
		<Step />
		<Tagged tag={now} /><Tagged tag="All" /><Tagged />
		<Plain tag={now} /><Plain tag="All" />
		<Pick tag={now} onPick={(value) => { last = value; hits++; }} />
		<Pick tag={hits} onPick={(value) => { last = value; hits++; }} />
		<p data-last>{last}</p>
		<i data-options attach={showOptions({ hits })}>x</i>
		<i data-options attach={showOptions({ hits: hits, label: 'a' })}>x</i>
	</main>
}
