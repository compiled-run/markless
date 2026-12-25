import { describe, expect, it } from 'vitest';
import { compileRuns } from '../../../../packages/compiler/src/compile-cache.ts';
import { createBlockCompiler } from './compile.ts';
import { nodeSourceHost } from './node-sources.ts';
import type { CodeFile } from './protocol.ts';

const shelf = `import { state } from '@markless/core';

export default function Shelf() @{
	let mugs = state(['tea', 'coffee']);

	<ul>
		@for (const mug of mugs; index i; key i) {
			<li>{mug}</li>
		}
	</ul>
}
`;

async function warningsOf(code: string) {
	const compiler = createBlockCompiler(nodeSourceHost(), 'warnings-test');
	const files: CodeFile[] = [{ name: 'shelf.tsrx', code }];
	const outcome = await compiler.compile(files);
	const before = compileRuns();
	const warnings = outcome.ok ? compiler.warnings(files) : [];
	expect(compileRuns(), 'the warnings come from the build compile, not a second one').toBe(before);
	return { outcome, warnings };
}

const codes = (warnings: readonly { message: string }[]) => warnings.map((w) => w.message.split(':')[0]);

describe('the warnings a block build raises', () => {
	it('reports an index key as a warning at its line, and the block still builds', async () => {
		const { outcome, warnings } = await warningsOf(shelf);
		expect(outcome.ok).toBe(true);
		expect(outcome, 'a block that does not ask for warnings gets the outcome it always did').not.toHaveProperty('warnings');
		expect(codes(warnings)).toEqual(['MARKLESS_REPEAT_KEY_IS_INDEX']);
		const [warning] = warnings;
		expect(warning).toMatchObject({ file: 'shelf.tsrx', line: 7, severity: 'warning' });
		expect(shelf.slice(warning!.start, warning!.end)).toContain('@for');
	});

	it('drops the warning for a markless-allow comment with a reason', async () => {
		const allowed = shelf.replace('\t\t@for', '\t\t// markless-allow MARKLESS_REPEAT_KEY_IS_INDEX: a fixed shelf\n\t\t@for');
		const { outcome, warnings } = await warningsOf(allowed);
		expect(outcome.ok).toBe(true);
		expect(warnings).toEqual([]);
	});

	it('keeps the warning, and adds one asking for a reason, for a comment without one', async () => {
		const bare = shelf.replace('\t\t@for', '\t\t// markless-allow MARKLESS_REPEAT_KEY_IS_INDEX\n\t\t@for');
		const { warnings } = await warningsOf(bare);
		expect(codes(warnings).sort()).toEqual(['MARKLESS_ALLOW_REASON_REQUIRED', 'MARKLESS_REPEAT_KEY_IS_INDEX']);
	});
});
