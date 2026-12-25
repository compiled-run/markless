import { computed, state } from '@markless/core';
import { tabs } from '../../../headless/components/src/index.ts';
import { loadPost } from './service.ts';

export function TabsPage() @{
	const view = state({ id: 'first', mode: 'system' });
	const post = computed(async () => await loadPost(view.id));

	<div>
		<header>
			<p data-mode>{view.mode}</p>
			<tabs.root value="light" onChange={(value) => (view.mode = value)}>
				<tabs.list>
					<tabs.trigger value="light" data-trigger>Light</tabs.trigger>
					<tabs.trigger value="dark" data-item="dark">Dark</tabs.trigger>
				</tabs.list>
				<tabs.content value="light">Light panel</tabs.content>
				<tabs.content value="dark">Dark panel</tabs.content>
			</tabs.root>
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
