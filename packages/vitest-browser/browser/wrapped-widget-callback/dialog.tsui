import type { Children } from '@markless/core';
import { modal } from '../../../headless/components/src/index.ts';

export type DialogProps = { readonly open: boolean; readonly onChange: (open: boolean) => void; readonly children?: Children };

export function Dialog({ open, onChange, children }: DialogProps) @{
	<modal.root open={open} onChange={onChange}>
		<modal.backdrop><modal.content>{children}</modal.content></modal.backdrop>
	</modal.root>
}
