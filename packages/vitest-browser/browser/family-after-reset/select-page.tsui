import { computed, state } from '@markless/core';
import { select } from '../../../headless/components/src/index.ts';
import { loadPost } from './service.ts';

export function SelectPage() @{
	const view = state({ id: 'first', mode: 'system' });
	const post = computed(async () => await loadPost(view.id));

	<div>
		<header>
			<p data-mode>{view.mode}</p>
			<select.root onChange={(value) => (view.mode = value)}>
				<select.label>Theme</select.label>
				<select.trigger data-trigger>Theme</select.trigger>
				<select.content data-content>
					<select.item value="light" data-item="light"><select.itemlabel>Light</select.itemlabel></select.item>
					<select.item value="dark" data-item="dark"><select.itemlabel>Dark</select.itemlabel></select.item>
					<select.item value="system" data-item="system"><select.itemlabel>System</select.itemlabel></select.item>
				</select.content>
			</select.root>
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
