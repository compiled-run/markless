import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// Parts nested by projection in one template (root > backdrop > content > children):
// each part's instance path already spells the parts it is projected through, so the
// chain marker names each path once rather than prefixing it with the one before.
const modal = readFileSync(
	new URL('../../headless/components/src/modal/modal.tsui', import.meta.url),
	'utf8',
);

const drawer = `import type { Children } from '@markless/core';
import { ModalBackdrop, ModalContent, ModalRoot } from './modal.tsui';

export default function Drawer({ children }: { readonly children?: Children }) @{
	<div>
		<ModalRoot>
			<ModalBackdrop>
				<ModalContent><div>{children}</div></ModalContent>
			</ModalBackdrop>
		</ModalRoot>
	</div>
}`;

test('the widget root a component composes around its children is named by its own instance path', async () => {
	const [, compiled] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/modal/modal.tsui', source: modal, importSource: './modal.tsui' },
		{ filename: 'src/modal/drawer.tsui', source: drawer },
	]);
	const marker = (compiled!.publicRenderModule.ssrModuleSource ?? '')
		.split('\n')
		.find((line) => line.includes('.marklessChildrenWidgetRoot ='));

	expect(marker).toContain('"ModalContent").length?"c0:p1:p2:"');
	expect(marker).toContain('"ModalBackdrop").length?"c0:p1:"');
	expect(marker).toContain('"ModalRoot").length?"c0:"');
});
