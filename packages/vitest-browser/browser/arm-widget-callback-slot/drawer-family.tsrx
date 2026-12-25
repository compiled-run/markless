import { shared, state } from '@markless/core';

export const drawerState = shared(
	() => {
		const drawer = state({ open: false });

		return {
			...drawer,
			onChange: undefined as ((open: boolean) => void) | undefined,
			setOpen(open: boolean) {
				drawer.open = open;
				drawer.onChange?.(open);
			},
		};
	},
	{ scope: 'subtree' },
);

export function DrawerRoot({ open = false, onChange, children }) @{
	const drawer = drawerState();
	drawer.onChange = onChange;
	drawer.open = open;

	<div data-drawer>{children}</div>
}

export function DrawerTrigger({ children }) @{
	const drawer = drawerState();

	<button type="button" data-drawer-trigger onClick={() => drawer.setOpen(drawer.open !== true)}>{children}</button>
}

export function DrawerContent({ children }) @{
	const drawer = drawerState();

	<section data-drawer-content hidden={drawer.open !== true}>{children}</section>
}
