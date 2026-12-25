import { computed } from '@markless/core';
import { select } from '@markless/ui';

interface Choice {
	readonly value: string;
	readonly label: string;
}

interface Props {
	readonly label: string;
	readonly value: string;
	readonly choices: readonly Choice[];
	/** As wide as its words instead of the row, as T3 has it for the send key. */
	readonly isNarrow: boolean;
	readonly onPick: (value: string) => void;
}

export default function SettingSelect({ label, value, choices, isNarrow, onPick }: Props) @{
	const shown = computed(() => choices.find((choice) => choice.value === value)?.label ?? '');

	<select.root value={value} onChange={(next: string) => onPick(next)} class={isNarrow ? 'max-w-full' : 'w-full sm:w-40'}>
		<select.trigger aria-label={label} class="setting-select">
			<span class="min-w-0 flex-1 truncate text-left">{shown}</span>
			<svg class="-me-1 size-3.5 shrink-0 text-muted-foreground opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
		</select.trigger>
		<select.content aria-label={label} class="setting-choices">
			@for (const choice of choices; key choice.value) {
				<select.item value={choice.value} class="setting-choice">
					<select.itemlabel class="min-w-0 flex-1">{choice.label}</select.itemlabel>
				</select.item>
			}
		</select.content>
	</select.root>
}
