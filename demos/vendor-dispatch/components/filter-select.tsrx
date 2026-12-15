import { computed, state } from '@markless/core';
import { select } from '@markless/ui';

export type FilterChoice = {
	readonly value: string;
	readonly label: string;
};

type FilterSelectProps = {
	readonly name: string;
	readonly label: string;
	readonly choices: readonly FilterChoice[];
	readonly chosen: string;
};

export default function FilterSelect({ name, label, choices, chosen }: FilterSelectProps) @{
	let value = state(chosen);
	const shownLabel = computed(() => labelOf(choices, value));

	<select.root class="filter" name={name} value={value} onChange={(next) => (value = next)}>
		<style>
			.filter {
				position: relative;
				display: grid;
				gap: 4px;
			}
			.trigger {
				min-width: 12rem;
				padding: 6px 10px;
				border: 1px solid #bbb;
				border-radius: 6px;
				background: white;
				text-align: left;
			}
			.choices {
				position: absolute;
				top: 100%;
				z-index: 1;
				margin-top: 4px;
				min-width: 12rem;
				padding: 4px;
				border: 1px solid #bbb;
				border-radius: 6px;
				background: white;
			}
			.choice {
				padding: 4px 8px;
				border-radius: 4px;
				cursor: pointer;
			}
			.choice:focus,
			.choice[ui-selected] {
				background: #e8eef8;
			}
		</style>
		<select.label>{label}</select.label>
		<select.trigger class="trigger">{shownLabel}</select.trigger>
		<select.field />
		<select.content class="choices">
			@for (const choice of choices; key choice.value) {
				<select.item class="choice" value={choice.value}>
					<select.itemlabel>{choice.label}</select.itemlabel>
				</select.item>
			}
		</select.content>
	</select.root>
}

function labelOf(choices: readonly FilterChoice[], value: string): string {
	const choice = choices.find((candidate) => candidate.value === value);
	return choice?.label ?? 'Any';
}
