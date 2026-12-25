import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';
import { accountName } from '../server/account.ts';

export default function Steps({ url }: PageProps) @{
	const step = computed(() => url.searchParams.get('step') ?? '1');
	let status = state('idle');
	const page = computed(async () => accountName());

	<main>
		<p data-step>{step}</p>
		<input data-note type="text" />
		@try {
			<p data-account>{page}</p>
		} @pending {
			<p>Loading</p>
		} @catch (error) {
			<p data-failed>{(error as Error).message}</p>
		}
		<button type="button" data-save onClick={async () => {
			await fetch('/api/save', { method: 'POST' });
			status = 'saved';
		}}>{'Save'}</button>
		<span data-status>{status}</span>
		<a data-second href="/server-read-steps?step=2">{'Second'}</a>
	</main>
}
