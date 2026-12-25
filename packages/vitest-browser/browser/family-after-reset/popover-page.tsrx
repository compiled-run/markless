import { computed, state } from '@markless/core';
import { popover } from '../../../headless/components/src/index.ts';
import { loadPost } from './service.ts';

export function PopoverPage() @{
	const view = state({ id: 'first', mode: 'system' });
	const post = computed(async () => await loadPost(view.id));

	<div>
		<header>
			<p data-mode>{view.mode}</p>
			<popover.root>
				<popover.trigger data-trigger>Share</popover.trigger>
				<popover.content data-content>
					<popover.title>Share</popover.title>
					<button type="button" data-item="dark" onClick={() => (view.mode = 'dark')}>Dark</button>
				</popover.content>
			</popover.root>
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
