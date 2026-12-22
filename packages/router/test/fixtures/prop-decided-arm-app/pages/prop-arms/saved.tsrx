import { computed } from '@markless/core';
import { IconPanel } from '../../components/panels.tsrx';
import { loadFlag } from '../../src/flag.ts';

export default function Saved() @{
	const flag = computed(async () => loadFlag());
	<main>
		<button
			type="button"
			data-save
			onClick={async () => {
				await fetch('/api/flag', { method: 'POST' });
			}}
		>
			Save
		</button>
		@try {
			<IconPanel open={flag.open} label="saved" />
		} @pending {
			<p>Loading</p>
		}
	</main>
}
