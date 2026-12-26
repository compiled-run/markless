import { shared, state } from '@markless/core';

export const groupState = shared(
	() => {
		const group: { value: string; onChange?: (value: string) => void } = state({ value: '' });
		return {
			...group,
			onChange: undefined as ((value: string) => void) | undefined,
			choose(next: string) {
				group.value = next;
				group.onChange?.(next);
			},
		};
	},
	{ scope: 'subtree' },
);

export const itemState = shared(
	() => {
		const item: { value: string } = state({ value: '' });
		return { ...item };
	},
	{ scope: 'subtree' },
);

export function Group({ onChange, children }: { readonly onChange?: (value: string) => void; readonly children?: unknown }) @{
	const group = groupState();
	group.onChange = onChange;

	<div>{children}</div>
}

export function Item({ value, children }: { readonly value: string; readonly children?: unknown }) @{
	const group = groupState();
	const item = itemState();
	item.value = value;

	<button type="button" data-value={value} onClick={() => group.choose(item.value)}>{children}</button>
}
