import { computed, state } from '@markless/core';
import { menu } from '../../../headless/components/src/index.ts';
import { loadPost } from './service.ts';

export function MenuPage() @{
	const view = state({ id: 'first', mode: 'system' });
	const post = computed(async () => await loadPost(view.id));

	<div>
		<header>
			<p data-mode>{view.mode}</p>
			<menu.root onChange={(value) => (view.mode = value)}>
				<menu.trigger data-trigger aria-label="Toggle theme">*</menu.trigger>
				<menu.content data-content>
					<menu.item value="light" data-item="light">Light</menu.item>
					<menu.item value="dark" data-item="dark">Dark</menu.item>
					<menu.item value="system" data-item="system">System</menu.item>
				</menu.content>
			</menu.root>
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
