import { element, state } from '@markless/core';
import { popover } from '@markless/ui';
import type { BaseRef } from '../lib/base-refs.ts';

interface Props {
	readonly base: string;
	readonly refs: readonly BaseRef[];
	readonly note: string;
	readonly onSearch: (query: string) => void;
	readonly onPick: (ref: string) => void;
}

// Which branch the changes are compared with.
export default function BaseRefPicker({ base, refs, note, onSearch, onPick }: Props) @{
	const search = element<HTMLInputElement | undefined>();
	const baseButton = element<HTMLButtonElement | undefined>();
	let showing = state(false);
	let query = state('');
	let at = state(0);

	function pick(ref: BaseRef | undefined) {
		if (!ref) return;
		showing = false;
		baseButton?.focus({ preventScroll: true });
		onPick(ref.ref);
	}

	<popover.root
		open={showing}
		onChange={(next: boolean) => {
			showing = next;
			if (!next) return;
			query = '';
			at = 0;
			onSearch('');
			search?.focus({ preventScroll: true });
		}}
		class="min-w-0 shrink"
	>
		<popover.trigger
			el={baseButton}
			aria-label={`Change comparison target. Currently ${base}`}
			class="flex h-6 max-w-48 min-w-9 cursor-pointer items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
		>
			<span class="truncate">{base}</span>
			<svg class="size-3.5 shrink-0 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
		</popover.trigger>
		<popover.content aria-label="Compare with" class="diff-menu z-50 flex w-72 max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-lg border border-border bg-card text-sm shadow-menu">
			<input
				el={search}
				type="search"
				role="combobox"
				aria-expanded="true"
				aria-controls="base-refs"
				aria-activedescendant={refs[at] ? `base-ref-${at}` : undefined}
				aria-label="Search refs"
				placeholder="Search refs..."
				value={query}
				onInput={(event) => {
					query = event.currentTarget.value;
					at = 0;
					onSearch(query);
				}}
				onKeyDown={(event) => {
					if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter') return;
					event.preventDefault();
					if (event.key === 'Enter') pick(refs.at(at));
					else at = Math.min(refs.length - 1, Math.max(0, at + (event.key === 'ArrowDown' ? 1 : -1)));
				}}
				class="h-9 shrink-0 border-b border-border/70 bg-transparent px-3 text-sm outline-none placeholder:text-placeholder"
			/>
			<div id="base-refs" role="listbox" aria-label="Refs" class="max-h-64 overflow-y-auto p-1">
				@for (const ref of refs; index place; key ref.ref) {
					<div
						id={`base-ref-${place}`}
						role="option"
						aria-selected={place === at ? 'true' : 'false'}
						onClick={() => pick(ref)}
						class="diff-menu-item aria-selected:bg-accent"
					>
						<span class="min-w-0 flex-1 truncate">{ref.label}</span>
						<span class="shrink-0 text-xs text-muted-foreground">{ref.note}</span>
					</div>
				}
			</div>
			@if (note) {
				<p class="px-3 pb-2 text-xs text-muted-foreground">{note}</p>
			}
		</popover.content>
	</popover.root>
}
