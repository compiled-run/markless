import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';
import { accountName } from '../server/account.ts';

export default function Account({ http }: PageProps) @{
	const cookies = http.request.headers.get('cookie') ?? '';
	const answer = /answer=(\d+)/.exec(cookies)?.[1];
	if (answer) http.response.status = Number(answer);
	if (cookies.includes('signed-out=page')) {
		http.response.status = 302;
		http.response.headers.set('location', '/server-read-sign-in?from=account');
	}
	http.response.headers.set('cache-control', 'public, max-age=60');
	http.response.headers.set('vary', 'accept-language');
	let status = state('idle');
	const page = computed(async () => accountName());

	<main>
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
	</main>
}
