import { computed, state } from '@markless/core';
import { slowRead } from '../server/slow-reads.ts';

export default function Streaming() @{
	let seen = state('not seen');
	let saved = state(0);
	const alone = computed(async () => slowRead('alone'));
	const left = computed(async () => slowRead('left'));
	const right = computed(async () => slowRead('right'));

	<main>
		<p data-seen onVisible={() => { seen = 'seen'; }}>{seen}</p>
		@try {
			<p data-alone>{alone}</p>
		} @pending {
			<p>Loading one</p>
		}
		@try {
			<p data-pair>{left}{' and '}{right}</p>
		} @pending {
			<p data-pair-loading>Loading two</p>
		}
		<button type="button" data-save onClick={async () => {
			await fetch('/api/rows', { method: 'POST' });
			saved++;
		}}>{'Save'}</button>
		<span data-saved>{saved}</span>
	</main>
}
