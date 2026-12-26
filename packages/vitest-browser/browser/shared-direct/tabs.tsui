import { shared, state } from '@markless/core';

export const tabs = shared(
	() => {
		const value = state({ open: '' });
		return {
			...value,
			show(next: string) {
				value.open = next;
			},
		};
	},
	{ scope: 'subtree' },
);

export function Tabs({ open, children }: { open: string; children?: unknown }) @{
	tabs.open = open;

	<div data-tabs ui-open={tabs.open}>{children}</div>
}

export function Tab({ name }: { name: string }) @{
	<button type="button" data-tab={name} onClick={() => tabs.show(name)}>{name}</button>
}

export function Panel() @{
	<span data-panel>{tabs.open}</span>
}
