import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { codePane } from '../../../tooling/code-blocks.ts';
import { expectCodePanes } from '../../../tooling/match-code-panes.ts';

const here = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

/** A demo file as its code band shows it: without the `<style>` block that only dresses the demo. */
function shown(source: string): string {
	return source.replace(/\n[ \t]*<style>[\s\S]*?<\/style>/g, '');
}

/** drink-pick.tsui is the card itself, so its band shows the component the reader would write. */
const DRINK_PICK = `import { storage } from '@markless/core';

export default function DrinkPick() @{
	let drink = storage('docs-drink', 'tea');

	<section>
		<button class="tea" onClick={() => (drink = 'tea')}>Tea</button>
		<button class="coffee" onClick={() => (drink = 'coffee')}>Coffee</button>
		<button class="cocoa" onClick={() => (drink = 'cocoa')}>Cocoa</button>
	</section>
}
`;

const SOURCES = {
	namePicker: [{ name: 'name-picker.tsui', code: shown(here('./name-picker.tsui')) }],
	talliesApp: [
		{ name: 'tally.tsui', code: shown(here('./tally-app.tsui')) },
		{
			name: 'tallies.tsui',
			code: shown(here('./tallies-app.tsui')).replace('./tally-app.tsui', './tally.tsui'),
		},
	],
	talliesSubtree: [
		{ name: 'tally.tsui', code: shown(here('./tally-subtree.tsui')) },
		{
			name: 'tallies.tsui',
			code: shown(here('./tallies-subtree.tsui')).replace('./tally-subtree.tsui', './tally.tsui'),
		},
	],
	drinkPick: [{ name: 'drink-pick.tsui', code: DRINK_PICK }],
};

// Starting the highlighter takes up to 5 s on CI and belongs to no test, so each test keeps its own limit.
let module: string;
beforeAll(async () => {
	const blocks: string[] = [];
	for (const [name, files] of Object.entries(SOURCES)) {
		const panes = await Promise.all(files.map((file, index) => codePane(file, index)));
		blocks.push(`export const ${name}: readonly PreviewFile[] = ${JSON.stringify(panes)};`);
	}
	module = `// Written by code-panes.test.ts from the demo files beside it. Run \`vp test -u\` to refresh.
import type { PreviewFile } from '../../docs/preview-card.tsui';

${blocks.join('\n\n')}
`;
}, 60_000);

describe('build preview code bands', () => {
	it('show the demo files as they are, highlighted (run with -u after editing a demo)', async () => {
		await expectCodePanes(module, new URL('./code-panes.ts', import.meta.url));
	});

	it('keep the drink-pick band true to the card it describes', () => {
		const card = here('./drink-pick.tsui');
		expect(card).toContain("storage('docs-drink', 'tea')");
		for (const drink of ['tea', 'coffee', 'cocoa'])
			expect(card).toContain(`<button class="${drink}" onClick={() => (drink = '${drink}')}>`);
	});
});
