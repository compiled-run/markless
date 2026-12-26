import { computed, state } from '@markless/core';
import { modal } from '../../../headless/components/src/index.ts';
import { loadPost } from './service.ts';

export function ModalPage() @{
	const view = state({ id: 'first', mode: 'system' });
	const post = computed(async () => await loadPost(view.id));

	<div>
		<header>
			<p data-mode>{view.mode}</p>
			<modal.root>
				<modal.trigger data-trigger>Settings</modal.trigger>
				<modal.backdrop>
					<modal.content data-content>
						<modal.title>Settings</modal.title>
						<button type="button" data-item="dark" onClick={() => (view.mode = 'dark')}>Dark</button>
						<modal.close>Close</modal.close>
					</modal.content>
				</modal.backdrop>
			</modal.root>
		</header>
		<main>
			<button type="button" data-switch onClick={() => (view.id = 'later')}>Later</button>
			@try {
				<p data-ok>{post}</p>
			} @pending {
				<p data-pending>Loading</p>
			} @catch (error, reset) {
				<p data-error>
					{error.message}
					<button type="button" data-reset onClick={reset}>Try again</button>
				</p>
			}
		</main>
	</div>
}
