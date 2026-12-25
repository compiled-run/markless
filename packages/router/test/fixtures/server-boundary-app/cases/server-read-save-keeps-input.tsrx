import { computed } from '@markless/core';
import { listRows } from '../server/rows.ts';

export default function KeepsWhatIsOnScreen() @{
	const rows = computed(async () => listRows());

	<main>
		<input data-note type="text" />
		<details data-more>
			<summary>{'More'}</summary>
			<p>{'Hidden until opened'}</p>
		</details>
		@try {
			<p data-count>{rows.length}</p>
		} @pending {
			<p>Loading</p>
		}
		<div style="height: 3000px">{'Tall'}</div>
		<button type="button" data-save onClick={async () => {
			await fetch('/api/rows', { method: 'POST' });
		}}>{'Add'}</button>
	</main>
}
