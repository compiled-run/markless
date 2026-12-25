import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { codePane } from '../../../tooling/code-blocks.ts';
import { expectCodePanes } from '../../../tooling/match-code-panes.ts';

const here = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

/** A demo file as its code band shows it: without the `<style>` block that only dresses the demo. */
function shown(source: string): string {
	return source.replace(/\n[ \t]*<style>[\s\S]*?<\/style>/g, '');
}

/** The wrapper as a contributor would write it: the Part names switch is this card's own lesson. */
const TYPO_COUNT_DEMO = `import PreviewCard, { Controls, Stage, Watch } from '../../docs/preview-card.tsui';
import Code from '../../docs/preview-card/code.tsui';
import { typoCount } from './code-panes.ts';
import TypoCount from './typo-count.tsui';

export default function TypoCountDemo() @{
	<PreviewCard name="typo-count" label="A demo and the card around it">
		<Controls title="A demo is two files" />
		<Stage>
			<TypoCount />
		</Stage>
		<Watch>typo-count.tsui made the button. typo-count-demo.tsui made this card around it.</Watch>
		<Code files={typoCount} />
	</PreviewCard>
}
`;

const SOURCES = {
	typoCount: [
		{ name: 'typo-count.tsui', code: shown(here('./typo-count.tsui')) },
		{ name: 'typo-count-demo.tsui', code: TYPO_COUNT_DEMO },
	],
};

// A cold shiki start takes 2 to 3.3 s on an M-series Mac and passed 20 s on a loaded one.
describe('contributing preview code bands', { timeout: 60_000 }, () => {
	it('show the demo files, highlighted (run with -u after editing a demo)', async () => {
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

	it('keep the wrapper band true to the card it describes', () => {
		const card = here('./typo-count-demo.tsui');
		for (const part of ['<Controls title="A demo is two files">', '<TypoCount />', '<Code files={typoCount} />'])
			expect(card).toContain(part);
	});
});
