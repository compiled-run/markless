import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';
import { savedRows, secretRun } from '../server/branches.ts';

export default function Branches({ http }: PageProps) @{
	const admin = (http.request.headers.get('cookie') ?? '').includes('role=admin');
	let shown = state(true);
	let open = state(false);
	let saved = state(0);
	const starts = computed(async () => savedRows('starts'));
	const around = computed(async () => savedRows('around'));
	const secret = computed(async () => secretRun());

	<main>
		@if (shown) {
			@try {
				<p data-starts>{starts}</p>
			} @pending {
				<p>Loading</p>
			}
		}
		@try {
			@if (open) {
				<p data-around>{around}</p>
			}
		} @pending {
			<p>Loading</p>
		}
		@if (admin) {
			@try {
				<p data-secret>{secret}</p>
			} @pending {
				<p>Loading</p>
			}
		}
		<button type="button" data-toggle-starts onClick={() => shown = !shown}>{'Shown'}</button>
		<button type="button" data-toggle-around onClick={() => open = !open}>{'Open'}</button>
		<button type="button" data-save onClick={async () => {
			await fetch('/api/rows', { method: 'POST' });
			saved++;
		}}>{'Save'}</button>
		<span data-saved>{saved}</span>
	</main>
}
