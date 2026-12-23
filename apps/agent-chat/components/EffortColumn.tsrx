import type { EffortView } from '../lib/effort.ts';

interface Props {
	readonly view: EffortView;
	readonly model: string;
	readonly onSet: (change: { readonly id: string; readonly value: string }) => void;
	/** Left goes back to the search field. */
	readonly onLeave: () => void;
}

// The chosen model's effort levels, and its other options below them.
export default function EffortColumn({ view, model, onSet, onLeave }: Props) @{
	<div
		onKeyDown={(event) => {
			if (event.altKey || event.ctrlKey || event.metaKey || event.target instanceof HTMLSelectElement) return;
			if (event.key === 'ArrowLeft') {
				event.preventDefault();
				onLeave();
				return;
			}
			if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
			event.preventDefault();
			const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=radio], select')];
			const at = rows.indexOf(document.activeElement as HTMLElement);
			rows[Math.min(rows.length - 1, Math.max(0, at + (event.key === 'ArrowDown' ? 1 : -1)))]?.focus();
		}}
		class="flex min-h-0 w-48 shrink-0 flex-col border-s border-border/70 bg-muted/40 h-full max-sm:w-full max-sm:border-s-0 max-sm:border-t"
	>
		<div class="shrink-0 px-3 pt-2.5">
			<div class="flex h-8.25 items-center gap-2 border-b border-border/70 pb-1.5 text-sm">
				<span class="text-muted-foreground">{view.heading}</span>
				<span class="ms-auto min-w-0 truncate text-xs text-muted-foreground">{model}</span>
			</div>
		</div>
		<div class="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain px-2 py-1.5">
			@if (view.effort) {
				<div role="radiogroup" aria-label={view.effort.label} class="flex flex-col gap-0.5">
					@for (const level of view.effort.choices; key level.value) {
						<button
							type="button"
							role="radio"
							aria-checked={level.isSelected ? 'true' : 'false'}
							tabindex={level.isTabStop ? 0 : -1}
							title={level.description || undefined}
							onClick={() => onSet({ id: view.effort?.id ?? '', value: level.value })}
							class="flex h-8 w-full shrink-0 cursor-pointer items-center gap-2 rounded-sm px-2 text-left text-sm text-foreground outline-none hover:bg-foreground/9 focus-visible:bg-foreground/9"
						>
							<span class="min-w-0 flex-1 truncate">{level.label}</span>
							@if (level.isDefault && !level.isSelected) {
								<span class="text-xs text-muted-foreground">Default</span>
							}
							@if (level.isSelected) {
								<svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7" /></svg>
							}
						</button>
					}
				</div>
			}
			<div class="flex flex-col gap-0.5">
			@for (const option of view.others; key option.id) {
				<label class="flex shrink-0 cursor-pointer flex-col rounded-sm px-2 py-1 text-sm hover:bg-foreground/9">
					<span class="truncate text-xs text-muted-foreground">{option.label}</span>
					<select onChange={(event) => onSet({ id: option.id, value: event.currentTarget.value })} class="w-full cursor-pointer appearance-none truncate bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-ring">
						@for (const each of option.choices; key each.value) {
							<option value={each.value} selected={each.isSelected}>{each.label}</option>
						}
					</select>
				</label>
			}
			</div>
			@if (!view.effort && view.others.length === 0) {
				<p class="flex h-8 items-center px-2 text-sm text-muted-foreground">No effort levels</p>
			}
		</div>
	</div>
}
