import { readFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { codePane } from '../../../tooling/code-blocks.ts';
import { expectCodePanes } from '../../../tooling/match-code-panes.ts';

const here = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

/** A demo file as its code band shows it: without the `<style>` block that only dresses the demo. */
function shown(source: string): string {
	return source.replace(/\n[ \t]*<style>[\s\S]*?<\/style>/g, '');
}

const SOURCES = {
	basket: [{ name: 'basket.tsui', code: shown(here('./basket.tsui')) }],
	basketMugsOnly: [{ name: 'basket.tsui', code: shown(here('./basket-mugs-only.tsui')).replace('BasketMugsOnly', 'Basket') }],
	mugName: [{ name: 'mug-name.tsui', code: shown(here('./mug-name.tsui')) }],
	noteDrawer: [{ name: 'note-drawer.tsui', code: shown(here('./note-drawer.tsui')) }],
};

// A cold shiki start takes 2 to 3.3 s on an M-series Mac and passed 20 s on a loaded one.
describe('concept preview code bands', { timeout: 60_000 }, () => {
	it('show the live demo files as they are, highlighted (run with -u after editing a demo)', async () => {
		const blocks: string[] = [];
		for (const [name, files] of Object.entries(SOURCES)) {
			const panes = await Promise.all(files.map((file, index) => codePane(file, index)));
			blocks.push(`export const ${name}: readonly PreviewFile[] = ${JSON.stringify(panes)};`);
		}
		const module = `// Written by code-panes.test.ts from the demo files beside it. Run \`vp test -u\` to refresh.
import type { PreviewFile } from '../../docs/preview-card.tsui';

${blocks.join('\n\n')}
`;
		await expectCodePanes(module, new URL('./code-panes.ts', import.meta.url));
	});
});
