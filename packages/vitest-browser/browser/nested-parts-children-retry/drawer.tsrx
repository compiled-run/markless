import type { Children } from '@markless/core';
import { computed } from '@markless/core';
import { modal } from '../../../headless/components/src/index.ts';

export function Drawer({ isShown, label, children }: { readonly isShown: boolean; readonly label: string; readonly children?: Children }) @{
	const isOpen = computed(() => isShown);

	<div>
		<modal.root open={isOpen}>
			<modal.backdrop>
				<modal.content aria-label={label}>
					<div data-drawer-body>{children}</div>
				</modal.content>
			</modal.backdrop>
		</modal.root>
	</div>
}
