import { computed, element, state } from '@markless/core';
import { modal } from '@markless/ui';
import { navigate } from '@markless/router';
import { diffPanel } from '../lib/diff-panel.tsrx';
import { focusOnOpen } from '../lib/focus.ts';
import { preferences } from '../lib/preferences.tsrx';
import { changedSettings, DEFAULT_SETTINGS, type SettingsPage, settingsLabel } from '../lib/settings-pages.ts';
import SettingsChat from './SettingsChat.tsrx';
import SettingsDiffs from './SettingsDiffs.tsrx';
import SettingsGeneral from './SettingsGeneral.tsrx';
import SettingsNav from './SettingsNav.tsrx';

const CLOSING_MS = 150;

// T3's settings: a large dialog over the page that is open, addressed by ?settings=<page>, so the page behind it keeps running.
export default function SettingsWindow({ page, path }: { readonly page: SettingsPage | ''; readonly path: string }) @{
	const prefs = preferences();
	const diff = diffPanel();
	const answers = element<HTMLDivElement | undefined>();
	let closing = state(false);
	let restoring = state(false);
	const isOpen = computed(() => page !== '' && !closing);
	const changed = computed(() => changedSettings({ timeFormat: prefs.timeFormat, files: diff.files, whitespace: diff.whitespaceSetting, layout: diff.layout, sendKey: prefs.sendKey, terminalClose: prefs.terminalClose }));

	<modal.root
		open={isOpen}
		onChange={(open: boolean) => {
			if (open) return;
			closing = true;
			// The address changes once the window has faded, so it does not go empty while it does.
			setTimeout(async () => {
				await navigate(path, { replace: true, scroll: false });
				closing = false;
			}, CLOSING_MS);
		}}
	>
		<modal.backdrop class="dialog-backdrop settings-backdrop">
			<modal.content aria-label="Settings" class="settings-window">
				<SettingsNav page={page} />
				<div class="flex min-h-0 min-w-0 flex-1 flex-col">
					<header class="flex h-12 shrink-0 items-center gap-3 border-b border-border ps-5 pe-2">
						<ol aria-label="Settings breadcrumb" class="m-0 flex min-w-0 list-none items-center gap-2 p-0 text-sm font-medium sm:gap-3">
							<li class="shrink-0 text-muted-foreground">Settings</li>
							<li aria-hidden="true" class="text-icon-muted">/</li>
							<li aria-current="page" class="min-w-0 truncate text-foreground">{settingsLabel(page)}</li>
						</ol>
						<div class="ms-auto flex shrink-0 items-center gap-1">
							@if (page === 'general') {
								<button type="button" aria-label="Restore device defaults" disabled={changed.length === 0} onClick={() => (restoring = true)} class="flex h-6 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-64">
									<svg class="size-3.5 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5" /></svg>
									<span class="max-sm:sr-only">Restore device defaults</span>
								</button>
							}
							<modal.close aria-label="Close" title="Close (Esc)" class="flex size-8 cursor-pointer items-center justify-center rounded-(--control-radius) text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:size-7">
								<svg class="size-4 opacity-80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
							</modal.close>
						</div>
					</header>
					<div class="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable_both-edges]">
						<div class="mx-auto flex w-full max-w-4xl flex-col gap-8 px-5 pt-6 pb-12 sm:px-6">
							@if (page === 'general') {
								<SettingsGeneral />
							} @else if (page === 'chat') {
								<SettingsChat />
							} @else if (page === 'diffs') {
								<SettingsDiffs />
							}
						</div>
					</div>
				</div>
				<modal.root open={restoring} alert onChange={(open: boolean) => (restoring = open)}>
					<modal.backdrop class="dialog-backdrop">
						<modal.content class="dialog dialog-wide">
							@if (restoring) {
								<span hidden attach={() => focusOnOpen(answers?.querySelector<HTMLElement>('button'))}></span>
							}
							<modal.title class="dialog-title max-sm:text-center">Restore default settings?</modal.title>
							<modal.description class="mt-2 text-sm text-muted-foreground max-sm:text-center">{`This will reset: ${changed.join(', ')}.`}</modal.description>
							<div el={answers} class="mt-10 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
								<modal.close class="min-h-8 cursor-pointer rounded-(--control-radius) border border-border bg-card px-2.5 py-1 text-sm font-medium text-foreground shadow-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:min-h-7">Cancel</modal.close>
								<button
									type="button"
									onClick={() => {
										restoring = false;
										prefs.setTimeFormat(DEFAULT_SETTINGS.timeFormat);
										prefs.setSendKey(DEFAULT_SETTINGS.sendKey);
										prefs.setTerminalClose('ask');
										diff.setLayout(DEFAULT_SETTINGS.layout);
										diff.setWhitespace(DEFAULT_SETTINGS.whitespace);
										diff.setFiles(DEFAULT_SETTINGS.files);
									}}
									class="min-h-8 cursor-pointer rounded-(--control-radius) bg-destructive px-2.5 py-1 text-sm font-medium text-white shadow-xs outline-none hover:bg-destructive/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-h-7"
								>Confirm</button>
							</div>
						</modal.content>
					</modal.backdrop>
				</modal.root>
			</modal.content>
		</modal.backdrop>
	</modal.root>
}
