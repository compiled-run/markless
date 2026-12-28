import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileRuns } from '../../../../packages/compiler/src/compile-cache.ts';
import { findCodeBlocks, withAllowed } from '../../../tooling/code-blocks.ts';
import { PAGES_DIR, shippedPages } from '../../../tooling/docs-pages.ts';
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

async function warningsOf(code: string, ...beside: CodeFile[]) {
	const compiler = createBlockCompiler(nodeSourceHost(), 'warnings-test');
	const files: CodeFile[] = [{ name: 'shelf.tsui', code }, ...beside];
	const outcome = await compiler.compile(files);
	const before = compileRuns();
	const warnings = outcome.ok ? compiler.warnings(files) : [];
	expect(compileRuns(), 'the warnings come from the build compile, not a second one').toBe(before);
	return { outcome, warnings };
}

const codes = (warnings: readonly { message: string }[]) => warnings.map((w) => w.message.split(':')[0]);

const allowing = shippedPages()
	.map((page) => join(PAGES_DIR, page))
	.flatMap((page) => findCodeBlocks(readFileSync(page, 'utf8'), page))
	.filter((block) => block.files.some((file) => file.allow));

describe('a sample that warns on purpose', () => {
	it('is found on the site', () => expect(allowing.length).toBeGreaterThan(0));

	it.each(allowing.map((block) => [block.entry, block] as const))('%s raises its allowed warnings for the reader and none in the site build', async (_, block) => {
		const compiler = createBlockCompiler(nodeSourceHost(), 'allow-test');
		const raised = async (files: CodeFile[]) => {
			expect((await compiler.compile(files)).ok).toBe(true);
			return compiler.warnings(files).map((w) => `${w.file}:${w.line} ${w.message.split(':')[0]}`);
		};
		const shown = [...block.files].sort((a, b) => Number(b.name === block.entry) - Number(a.name === block.entry));
		expect((await raised(shown.map(({ name, code }) => ({ name, code })))).sort()).toEqual(
			shown.flatMap((file) => (file.allow ?? []).map(({ line, code }) => `${file.name}:${line} ${code}`)).sort(),
		);
		expect(await raised(shown.map(({ name, code, allow }) => ({ name, code: withAllowed(code, allow) })))).toEqual([]);
	});
});

describe('the warnings a block build raises', () => {
	it('reports an index key as a warning at its line, and the block still builds', async () => {
		const { outcome, warnings } = await warningsOf(shelf);
		expect(outcome.ok).toBe(true);
		expect(outcome, 'a block that does not ask for warnings gets the outcome it always did').not.toHaveProperty('warnings');
		expect(codes(warnings)).toEqual(['MARKLESS_REPEAT_KEY_IS_INDEX']);
		const [warning] = warnings;
		expect(warning).toMatchObject({ file: 'shelf.tsui', line: 7, severity: 'warning' });
		expect(shelf.slice(warning!.start, warning!.end)).toContain('@for');
	});

	it('tells shared state of another file from a plain value that a component changes', async () => {
		const page = (file: string) => `import { state } from '@markless/core';
import { viewer } from './${file}';

export default function Page() @{
	let open = state(false);
	const v = viewer();
	v.name = 'Ann';
	<main>
		<button onClick={() => { open = true; }}>Open</button>
		@if (open) { <b>{v.name}</b> }
	</main>
}
`;
		const shared = `import { shared, state } from '@markless/core';

export const viewer = shared(() => {
	let name = state('Bo');
	return { name };
});
`;
		const raised = async (name: string, code: string) => {
			const { outcome, warnings } = await warningsOf(page(name), { name, code });
			expect(outcome.ok, JSON.stringify(outcome)).toBe(true);
			return codes(warnings);
		};
		expect(await raised('viewer.tsui', shared)).toEqual([]);
		expect(await raised('viewer.ts', "export const viewer = () => ({ name: 'Bo' });\n")).toEqual(['MARKLESS_BODY_CHANGE_NOT_REPEATED']);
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
