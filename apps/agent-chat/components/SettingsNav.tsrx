import { computed, element, state } from '@markless/core';
import { navigate } from '@markless/router';
import { escapeGoesTo } from '../lib/focus.ts';
import { findSettings, SETTINGS_PAGES, type SettingsEntry, type SettingsPage, settingsLabel } from '../lib/settings-pages.ts';
import { revealSetting } from '../lib/settings-target.ts';
import SettingIcon from './SettingIcon.tsrx';

// T3's SettingsSidebarNav: the pages, or what the search found. Below 768px a strip of icons that the search spreads over the page.
export default function SettingsNav({ page }: { readonly page: SettingsPage | '' }) @{
	const searchBox = element<HTMLInputElement | undefined>();
	const searchButton = element<HTMLButtonElement | undefined>();
	let typed = state('');
	let at = state(0);
	let isWide = state(false);
	let isInBox = state(false);
	const isSearching = computed(() => typed.trim() !== '');
	const found = computed(() => findSettings(typed));

	function clear() {
		typed = '';
		at = 0;
		searchBox?.focus();
	}

	function go(entry: SettingsEntry | undefined) {
		if (!entry) return;
		isWide = false;
		revealSetting(entry.id);
		if (entry.page !== page) navigate(`?settings=${entry.page}`, { replace: true, scroll: false });
	}

	<nav
		aria-label="Settings sections"
		data-wide={isWide ? 'true' : 'false'}
		onDocumentKeyDown={(event) => {
			if ((event.key === 'f' && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) || (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !isInBox)) {
				event.preventDefault();
				isWide = true;
				searchBox?.focus();
				searchBox?.select();
			}
		}}
		class="settings-nav"
	>
		<label class="settings-search">
			<svg class="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 21-4.34-4.34M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0" /></svg>
			<input
				el={searchBox}
				type="text"
				role="combobox"
				aria-label="Search settings"
				aria-autocomplete="list"
				aria-expanded={found.length > 0 ? 'true' : 'false'}
				aria-controls={found.length > 0 ? 'settings-found' : undefined}
				aria-activedescendant={found.length > 0 ? `setting-found-${at}` : undefined}
				placeholder="Search"
				value={typed}
				onFocus={() => (isInBox = true)}
				onBlur={() => (isInBox = false)}
				onInput={(event) => {
					typed = event.currentTarget.value;
					at = 0;
				}}
				onKeyDown={(event) => {
					if (event.isComposing || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter')) return;
					event.preventDefault();
					if (found.length === 0) return;
					if (event.key === 'Enter') {
						go(found.at(at));
						return;
					}
					at = (at + (event.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length;
					document.getElementById(`setting-found-${at}`)?.scrollIntoView({ block: 'nearest' });
				}}
				class="min-w-0 flex-1 bg-transparent text-base font-medium text-foreground outline-none placeholder:text-sidebar-muted-foreground md:text-sm"
			/>
			@if (isSearching) {
				<button type="button" aria-label="Clear settings search" onClick={() => clear()} attach={() => escapeGoesTo(() => { typed = ''; at = 0; searchBox?.focus(); })} class="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
					<svg class="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
				</button>
			} @else {
				<kbd class="pointer-events-none inline-flex h-5 min-w-5 items-center justify-center rounded bg-foreground/7 px-1 font-sans text-xs font-medium text-muted-foreground">/</kbd>
			}
		</label>
		@if (isWide && !isSearching) {
			<span hidden attach={() => escapeGoesTo(() => { isWide = false; searchButton?.focus(); })}></span>
		}
		@if (!isSearching) {
			<ul class="settings-pages">
				<li class="settings-find">
					<button el={searchButton} type="button" aria-label="Search settings" onClick={() => { isWide = true; searchBox?.focus(); }} class="settings-link">
						<svg class="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 21-4.34-4.34M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0" /></svg>
					</button>
				</li>
				@for (const each of SETTINGS_PAGES; key each.page) {
					<li>
						<button
							type="button"
							aria-current={each.page === page ? 'page' : undefined}
							onClick={() => {
								isWide = false;
								navigate(`?settings=${each.page}`, { replace: true, scroll: false });
							}}
							class="settings-link"
						>
							<SettingIcon page={each.page} />
							<span class="settings-word">{each.label}</span>
						</button>
					</li>
				}
			</ul>
		}
		@if (isSearching && found.length === 0) {
			<p role="status" class="px-2 py-6 text-center text-xs text-sidebar-muted-foreground">No settings found</p>
		}
		@if (found.length > 0) {
			<ul id="settings-found" role="listbox" aria-label="Settings search results" class="settings-pages">
				@for (const entry of found; index place; key entry.id) {
					<li
						id={`setting-found-${place}`}
						role="option"
						aria-selected={place === at ? 'true' : 'false'}
						onMouseMove={() => (at = place)}
						onClick={() => go(entry)}
						class="settings-link settings-result"
					>
						<SettingIcon page={entry.page} />
						<span class="min-w-0 flex-1">
							<span class="block truncate text-sm font-medium text-foreground">{entry.title}</span>
							<span class="block truncate text-2xs text-sidebar-muted-foreground">{settingsLabel(entry.page)}</span>
						</span>
					</li>
				}
			</ul>
		}
	</nav>
}
