import { computed, element, state } from '@markless/core';
import { popover } from '@markless/ui';
import { effortView, withOptionSet } from '../lib/effort.ts';
import {
	changedModel,
	FAVORITES,
	highlightedKey,
	type ModelCatalog,
	type ModelChoice,
	modelKey,
	nextKey,
	openingView,
	type PickerItem,
	pickerItems,
	railItems,
} from '../lib/models.ts';
import AccessPicker from './AccessPicker.tsrx';
import EffortColumn from './EffortColumn.tsrx';
import ProviderBadge from './ProviderBadge.tsrx';

interface Props {
	readonly catalog: ModelCatalog;
	readonly choice: ModelChoice | null;
	/** The driver a started thread keeps; '' while any agent may be picked. */
	readonly lockedTo: string;
	readonly access: string;
	readonly onAccess: (mode: string) => void;
	readonly onOpen: () => void;
	readonly onPick: (choice: ModelChoice) => void;
	readonly onStar: (key: string) => void;
}

// T3's model picker: agents in a rail, a search field, and the chosen agent's models.
export default function ModelPicker({ catalog, choice, lockedTo, access, onAccess, onOpen, onPick, onStar }: Props) @{
	const search = element<HTMLInputElement | undefined>();
	const rail = element<HTMLDivElement | undefined>();
	const levels = element<HTMLDivElement | undefined>();
	let showing = state(false);
	let query = state('');
	let tab = state(FAVORITES);
	let open = state<readonly string[]>([]);
	let wanted = state('');
	const chosen = computed(() => catalog.models.find((model) => choice !== null && model.key === modelKey(choice)));
	// The server has not said which models it has.
	const isWaiting = computed(() => catalog.providers.length === 0 && choice === null);
	const label = computed(() => chosen?.shortName ?? (choice?.model || 'Choose model'));
	const effort = computed(() => effortView(chosen?.options ?? [], choice?.options ?? []));
	const agents = computed(() => railItems(catalog, lockedTo));
	const items = computed(() => pickerItems({ catalog, tab, query, open, choice, lockedTo }));
	const highlighted = computed(() => highlightedKey(items, wanted));
	const searching = computed(() => query.trim() !== '');

	function use(item: PickerItem | undefined) {
		if (!item || item.disabled) return;
		if (item.kind !== 'model') {
			open = item.isOpen ? open.filter((key) => key !== item.key) : [...open, item.key];
			wanted = item.key;
			return;
		}
		const next = changedModel(catalog, choice, item.key);
		if (!next) return;
		onPick(next);
		levels?.querySelector<HTMLElement>('[aria-checked=true]')?.focus({ preventScroll: true });
	}

	function setOption(id: string, value: string) {
		if (choice) onPick({ ...choice, options: withOptionSet(chosen?.options ?? [], choice.options, id, value) });
	}

	<popover.root
		open={showing}
		onChange={(next: boolean) => {
			showing = next;
			if (!next) return;
			const view = openingView(catalog, choice, lockedTo);
			query = '';
			wanted = '';
			tab = view.tab;
			open = view.open;
			onOpen();
			// On a phone the field would raise the keyboard over the list.
			if (!matchMedia('(pointer: coarse)').matches) search?.focus({ preventScroll: true });
		}}
		class="min-w-0 shrink"
	>
		<popover.trigger
			disabled={isWaiting}
			data-waiting={isWaiting ? '' : undefined}
			aria-label={`Model: ${label}${effort.suffix ? `, ${effort.suffix}` : ''}${effort.isFast ? ', Fast' : ''}`}
			class="flex h-7 max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-(--control-radius) ps-1.5 pe-2 text-sm font-medium whitespace-nowrap text-phone-muted outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-expanded:bg-accent data-waiting:invisible md:text-foreground/80 md:hover:text-foreground"
		>
			<ProviderBadge initials={chosen?.initials ?? ''} accent={chosen?.accent ?? ''} large={false} />
			<span class="max-w-56 min-w-0 truncate">{label}</span>
			@if (effort.suffix) {
				<span data-effort class="shrink-0 text-muted-foreground">{effort.suffix}</span>
			}
			@if (effort.isFast) {
				<svg class="size-3 shrink-0 text-warning" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg>
			}
		</popover.trigger>
		<popover.content
			aria-label="Choose model"
			class="model-picker z-50 flex w-138 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-lg border border-border bg-card text-foreground shadow-menu"
		>
			<div class="flex h-86.5 min-h-0 max-sm:h-auto max-sm:flex-col">
			<div class="flex min-w-0 flex-1 flex-row max-sm:h-56 max-sm:flex-none">
			@if (!searching) {
				<div
					el={rail}
					role="toolbar"
					aria-label="Providers"
					aria-orientation="vertical"
					onKeyDown={(event) => {
						if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
						if (event.key === 'ArrowRight') {
							event.preventDefault();
							search?.focus();
							return;
						}
						if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
						event.preventDefault();
						const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
						const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
						buttons[(at + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
					}}
					class="flex w-11 shrink-0 flex-col gap-1 overflow-y-auto overscroll-contain bg-muted/30 p-1"
				>
					<button
						type="button"
						aria-label="Favorites"
						title="Favorites"
						aria-pressed={tab === FAVORITES ? 'true' : 'false'}
						onClick={() => {
							tab = FAVORITES;
							wanted = '';
							if (!matchMedia('(pointer: coarse)').matches) search?.focus();
						}}
						class="rail-button"
					>
						<svg class="size-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2L5.8 21 7 14.2 2 9.3l6.9-1z" /></svg>
					</button>
					<div class="border-b border-border/70" aria-hidden="true"></div>
					@for (const agent of agents; key agent.id) {
						<button
							type="button"
							aria-label={agent.hint}
							title={agent.hint}
							aria-pressed={tab === agent.id ? 'true' : 'false'}
							disabled={agent.disabled}
							onClick={() => {
								tab = agent.id;
								wanted = '';
								if (!matchMedia('(pointer: coarse)').matches) search?.focus();
							}}
							class="rail-button"
						>
							<ProviderBadge initials={agent.initials} accent={agent.accent} large={true} />
						</button>
					}
				</div>
			}
			<div class="flex min-w-0 flex-1 flex-col border-s border-border/70 bg-muted/40">
				<label class="block shrink-0 cursor-text px-3 pt-2.5">
					<span class="relative block border-b border-border/70 pb-1.5 focus-within:border-ring">
						<svg class="pointer-events-none absolute start-0 top-1.5 size-4 text-muted-foreground/55" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
						<input
							el={search}
							type="text"
							role="combobox"
							aria-label="Search models"
							aria-expanded="true"
							aria-controls="model-picker-list"
							aria-activedescendant={highlighted ? `model-option-${highlighted}` : undefined}
							placeholder="Search models..."
							autocomplete="off"
							spellcheck={false}
							value={query}
							onInput={(event) => {
								query = event.currentTarget.value;
								wanted = '';
							}}
							onKeyDown={(event) => {
								if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
								if ((event.key === 'ArrowLeft' && !event.shiftKey && query === '') || (event.key === 'Tab' && event.shiftKey && !searching)) {
									event.preventDefault();
									(rail?.querySelector<HTMLButtonElement>('[aria-pressed=true]:not(:disabled)') ?? rail?.querySelector<HTMLButtonElement>('button'))?.focus();
									return;
								}
								if (event.key === 'ArrowRight' && !event.shiftKey && event.currentTarget.selectionStart === event.currentTarget.value.length) {
									const level = levels?.querySelector<HTMLElement>('[tabindex="0"]');
									if (!level) return;
									level.focus();
									return;
								}
								if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
									event.preventDefault();
									wanted = nextKey(items, highlighted, event.key === 'ArrowDown' ? 1 : -1);
									document.getElementById(`model-option-${wanted}`)?.scrollIntoView({ block: 'nearest' });
									return;
								}
								if (event.key === 'Enter') {
									event.preventDefault();
									use(items.find((item) => item.key === highlighted));
									return;
								}
							}}
							class="h-6.5 w-full bg-transparent ps-6 text-base outline-none placeholder:text-muted-foreground md:text-sm"
						/>
					</span>
				</label>
				<ul id="model-picker-list" role="listbox" aria-label="Models" class="m-0 min-h-0 flex-1 list-none overflow-x-hidden overflow-y-auto overscroll-contain px-2 py-1.5">
					@for (const item of items; key item.key) {
						<li
							id={`model-option-${item.key}`}
							role="option"
							aria-selected={item.isSelected ? 'true' : 'false'}
							aria-disabled={item.disabled ? 'true' : undefined}
							aria-expanded={item.kind === 'model' || item.disabled ? undefined : item.isOpen ? 'true' : 'false'}
							data-highlighted={item.key === highlighted ? '' : undefined}
							onClick={() => use(item)}
							class="group mb-0.5 flex min-h-8 cursor-pointer items-center gap-2 rounded-sm px-2 py-1 text-sm hover:bg-foreground/9 aria-disabled:cursor-not-allowed aria-disabled:opacity-64 data-highlighted:bg-foreground/9 md:min-h-7"
						>
							@if (item.kind === 'model') {
								<ProviderBadge initials={item.initials} accent={item.accent} large={false} />
							}
							<span class={item.kind === 'older' ? 'min-w-0 truncate text-muted-foreground' : 'min-w-0 truncate'}>
								{item.label}
								@if (item.provider) {
									<span class="sr-only">{`, ${item.provider}`}</span>
								}
							</span>
							@if (item.isSelected) {
								<svg data-chosen class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7" /></svg>
							}
							@if (item.note) {
								<span class="min-w-0 shrink truncate text-xs text-muted-foreground">{item.note}</span>
							}
							@if (item.isNew) {
								<span aria-label="New model" class="shrink-0 rounded border border-primary/35 bg-primary/15 px-0.5 py-px text-[9px] leading-none font-bold tracking-wide text-primary uppercase">New</span>
							}
							<span class="flex-1"></span>
							@if (item.kind === 'model') {
								<button
									type="button"
									tabindex={-1}
									aria-label={item.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
									title={item.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
									onClick={(event) => {
										event.stopPropagation();
										onStar(item.key);
									}}
									class="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
								>
									<svg class={item.isFavorite ? 'size-3 text-warning' : 'size-3 opacity-0 group-hover:opacity-100 group-data-highlighted:opacity-100 pointer-coarse:opacity-100'} viewBox="0 0 24 24" fill={item.isFavorite ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2L5.8 21 7 14.2 2 9.3l6.9-1z" /></svg>
								</button>
							}
						</li>
					}
				</ul>
				@if (items.length === 0) {
					<p role="status" class="p-2 pb-4 text-center text-sm text-muted-foreground">{tab === FAVORITES && !searching ? 'No favorites yet' : 'No models found'}</p>
				}
			</div>
			</div>
			<div el={levels} data-effort-column class="min-h-0 shrink-0 max-sm:h-40">
			<EffortColumn
				view={effort}
				model={label}
				onSet={({ id, value }) => setOption(id, value)}
				onLeave={() => search?.focus()}
			/>
			</div>
			</div>
			<div class="flex flex-wrap items-center gap-2 border-t border-border/70 bg-muted/40 px-3 py-2">
				@if (effort.speed) {
					<div role="radiogroup" aria-label={effort.speed.label} class="flex rounded-lg bg-foreground/6 p-0.5">
						@for (const speed of effort.speed.choices; key speed.value) {
							<button
								type="button"
								role="radio"
								aria-checked={speed.isSelected ? 'true' : 'false'}
								title={speed.description || undefined}
								onClick={() => setOption(effort.speed?.id ?? '', speed.value)}
								class="flex h-6 cursor-pointer items-center justify-center rounded-md px-2 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-checked:bg-card aria-checked:text-foreground"
							>{speed.label}</button>
						}
					</div>
				}
				<span class="flex-1"></span>
				<AccessPicker mode={access} onPick={onAccess} />
			</div>
		</popover.content>
		<style>
			.rail-button {
				position: relative;
				display: flex;
				width: 100%;
				aspect-ratio: 1;
				flex-shrink: 0;
				align-items: center;
				justify-content: center;
				border-radius: 0.375rem;
				cursor: pointer;
				outline: none;
			}
			.rail-button:hover,
			.rail-button:focus-visible {
				background: color-mix(in srgb, var(--foreground) 10%, transparent);
			}
			.rail-button:disabled {
				cursor: not-allowed;
				opacity: 0.5;
				background: none;
			}
			.rail-button[aria-pressed='true']::after {
				content: '';
				position: absolute;
				inset-inline-end: 0;
				height: 1.25rem;
				width: 0.1875rem;
				border-radius: 9999px;
				background: var(--primary);
			}
		</style>
	</popover.root>
}
