import type { Children } from '@markless/core';

export function Panel({ open, id, children }: { readonly open: boolean; readonly id: string; readonly children?: Children }) @{
	<section data-panel={id} hidden={!open}>{children}</section>
}

export function Confirm({ open, id, onClose }: { readonly open: boolean; readonly id: string; readonly onClose: () => void }) @{
	<Panel open={open} id={id}><button data-close={id} onClick={onClose}>close</button></Panel>
}
