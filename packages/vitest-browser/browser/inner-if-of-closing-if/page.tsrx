import { computed, state } from '@markless/core';
import { Panel } from './panel.tsrx';

type Answer = { readonly data: { readonly note: { readonly name: string } | null } | null };

export default function Page() @{
	let answer = state('note');
	const page = computed(async (): Promise<Answer> => {
		const now = answer;
		await Promise.resolve();
		return { data: now === 'none' ? null : { note: now === 'note' ? { name: 'koala' } : null } };
	});

	<main>
		@for (const to of ['note', 'empty', 'none']; key to) {
			<button data-to={to} onClick={() => (answer = to)}>{to}</button>
		}
		@try {
			<div data-shown>
				@if (page.data) {
					<div>
						@if (page.data.note) {
							<Panel name={page.data.note.name} />
						} @else {
							<p>no note</p>
						}
					</div>
				} @else {
					<p>nothing</p>
				}
			</div>
		} @catch (error) {
			<p>{error.message}</p>
		}
	</main>
}
