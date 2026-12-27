import { readFileSync } from 'node:fs';
import { beforeAll, describe, it } from 'vitest';
import { codePane } from '../../../../tooling/code-blocks.ts';
import { expectCodePanes } from '../../../../tooling/match-code-panes.ts';

const here = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

/** A demo file as its code band shows it: without the `<style>` block that only dresses the demo. */
function shown(source: string): string {
	return source.replace(/\n[ \t]*<style>[\s\S]*?<\/style>/g, '');
}

const SOURCES = {
	editAddress: [{ name: 'edit-address.tsui', code: shown(here('./edit-address.tsui')) }],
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
import type { PreviewFile } from '../../../docs/preview-card.tsui';

${blocks.join('\n\n')}
`;
}, 60_000);

describe('ui overview preview code bands', () => {
	it('show the demo files, highlighted (run with -u after editing a demo)', async () => {
		await expectCodePanes(module, new URL('./code-panes.ts', import.meta.url));
	});
});
