import type { Children } from '@markless/core';
import { settingArrived } from '../lib/settings-target.ts';

interface Props {
	readonly id: string;
	readonly title: string;
	readonly text: string;
	readonly isChanged: boolean;
	readonly resetLabel: string;
	readonly onReset: () => void;
	readonly children: Children;
}

// T3's SettingsRow: the name, what it does and its control, with a way back to the default once it was changed.
export default function SettingRow({ id, title, text, isChanged, resetLabel, onReset, children }: Props) @{
	<div id={id} tabindex={-1} attach={(row) => settingArrived(row)} class="setting-row @container/setting rounded-xl px-3 py-3 outline-none sm:px-4">
		<div class="flex flex-col gap-3 @min-[32rem]/setting:grid @min-[32rem]/setting:grid-cols-[minmax(0,1fr)_auto] @min-[32rem]/setting:items-center @min-[32rem]/setting:gap-8">
			<div class="min-w-0 flex-1 space-y-1">
				<div class="flex min-h-5 items-center gap-1.5">
					<h3 class="min-w-0 text-sm font-medium text-foreground">{title}</h3>
					@if (isChanged) {
						<button
							type="button"
							aria-label={resetLabel}
							title="Reset to default"
							onClick={(event) => {
								// The button goes away with the reset, so the row takes the focus.
								event.currentTarget.closest<HTMLElement>('.setting-row')?.focus({ preventScroll: true });
								onReset();
							}}
							class="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
						>
							<svg class="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" /></svg>
						</button>
					}
				</div>
				<p class="max-w-2xl text-xs leading-normal text-pretty text-muted-foreground">{text}</p>
			</div>
			<div class="flex w-full min-w-0 shrink-0 items-center gap-2 @min-[32rem]/setting:w-auto @min-[32rem]/setting:justify-end">{children}</div>
		</div>
	</div>
}
