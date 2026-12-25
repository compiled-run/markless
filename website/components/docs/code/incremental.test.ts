import { mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileFiles, createBlockCompiler } from './compile.ts';
import {
	BUILD_ID,
	corpus,
	editSteps,
	editText,
	firstDifference,
	withFile,
} from './incremental-corpus.ts';
import { isTrialPage } from '../../../tooling/docs-pages.ts';
import { nodeSourceHost } from './node-sources.ts';

// On disk, so the bundler's own file reads see the block's files as they do in the compile worker.
const folder = join(realpathSync(mkdtempSync(join(tmpdir(), 'markless-code-'))), 'code');
const shipped = corpus.filter((block) => !isTrialPage(block.name));
const trial = corpus.filter((block) => isTrialPage(block.name));

describe('incremental compiles', () => {
	it('covers every <Code> block on a shipped page', () => {
		expect(shipped.length).toBeGreaterThan(20);
		expect(shipped.filter((block) => block.files.length > 1).length).toBeGreaterThan(0);
		for (const block of shipped)
			expect(editSteps(block).length, `${block.name} gets no edit`).toBeGreaterThan(4);
	});

	it.each(shipped.map((block) => [block.name, block] as const))(
		'%s builds what a cold build builds after every edit',
		async (_name, block) => {
			const compiler = createBlockCompiler(nodeSourceHost(folder), BUILD_ID);
			const mismatches: string[] = [];
			const steps = editSteps(block);
			for (const step of steps) {
				const incremental = await compiler.compile(step.files);
				const cold = await compileFiles(step.files, BUILD_ID, nodeSourceHost(folder));
				const difference = firstDifference(incremental, cold);
				if (difference)
					mismatches.push(`${block.name} after "${step.name}": ${difference}`);
				if (step.name === 'introduce a syntax error') expect(incremental.ok).toBe(false);
				else expect(cold.ok, JSON.stringify(!cold.ok && cold.diagnostics)).toBe(true);
			}
			expect(mismatches).toEqual([]);
		},
		120_000,
	);

	it('rebuilds what a parent links from a child or constant it imports', async () => {
		const card = `import { state } from '@markless/core';
import Badge from './badge.tsrx';
import { label } from './label.ts';

export default function Card() @{
	let n = state(1);
	<section>
		<Badge value={n} title={label} />
		<button onClick={() => n++}>Add</button>
	</section>
}
`;
		const props = '{ value, title }: { value: number; title: string }';
		const badges = [
			`export default function Badge(${props}) @{\n\t<strong>{title}{value}</strong>\n}\n`,
			`import { state } from '@markless/core';\n\nexport default function Badge(${props}) @{\n\tlet open = state(false);\n\t<strong onClick={() => (open = !open)}>{title}{value}</strong>\n}\n`,
			`export default function Badge({ value }: { value: number }) @{\n\t<strong>{value}</strong>\n}\n`,
		];
		const steps = [
			[badges[0]!, 'A'],
			[badges[0]!, 'B'],
			[badges[1]!, 'B'],
			[badges[2]!, 'B'],
			[badges[0]!, 'A'],
		] as const;
		const compiler = createBlockCompiler(nodeSourceHost(folder), BUILD_ID);
		const mismatches: string[] = [];
		for (const [index, [badge, label]] of steps.entries()) {
			const files = [
				{ name: 'card.tsrx', code: card },
				{ name: 'badge.tsrx', code: badge },
				{ name: 'label.ts', code: `export const label = '${label}';\n` },
			];
			const incremental = await compiler.compile(files);
			const difference = firstDifference(
				incremental,
				await compileFiles(files, BUILD_ID, nodeSourceHost(folder)),
			);
			if (difference) mismatches.push(`step ${index}: ${difference}`);
			if (index > 0) expect(compiler.lastBuild.transformed).toContain(`${folder}/card.tsrx`);
		}
		expect(mismatches).toEqual([]);
	}, 120_000);

	it('rebuilds a file whose transform failed when the next edit is to another file', async () => {
		const card = (child: string) => `import Badge from './badge.tsrx';

export default function Card() @{
	<section>${child}</section>
}
`;
		const badge = (close: string) =>
			`export default function Badge({ value }: { value: number }) @{\n\t<strong>{value}${close}\n}\n`;
		const steps = [
			[card('<Badge value={1} />'), badge('</strong>')],
			[card('<Badge value={1} />'), badge('</strong')],
			[card('<p>none</p>'), badge('</strong')],
			[card('<Badge value={1} />'), badge('</strong')],
			[card('<Badge value={1} />'), badge('</strong>')],
		] as const;
		const compiler = createBlockCompiler(nodeSourceHost(folder), BUILD_ID);
		const mismatches: string[] = [];
		for (const [index, [entry, child]] of steps.entries()) {
			const files = [
				{ name: 'card.tsrx', code: entry },
				{ name: 'badge.tsrx', code: child },
			];
			const incremental = await compiler.compile(files);
			const difference = firstDifference(
				incremental,
				await compileFiles(files, BUILD_ID, nodeSourceHost(folder)),
			);
			if (difference) mismatches.push(`step ${index}: ${difference}`);
			expect(incremental.ok, `step ${index}`).toBe(index === 0 || index === 4);
		}
		expect(mismatches).toEqual([]);
	}, 120_000);

	it('builds a page again when an edit to a .ts its child imports drops the page\'s resolver', async () => {
		const files = (steps: string) => [
			{ name: 'pages/manual/[...rest].tsrx', code: "import Binder from '../../binder.tsrx';\n\nexport default function Manual({ params }: { params: { rest: string } }) @{\n\t<Binder rest={params.rest} />\n}\n" },
			{
				name: 'binder.tsrx',
				code: "import { state } from '@markless/core';\nimport { steps } from './manual.ts';\n\nexport default function Binder({ rest }: { rest: string }) @{\n\tlet at = state(0);\n\t<button onClick={() => at++}>{rest} {steps[at]}</button>\n}\n",
			},
			{ name: 'manual.ts', code: `export const steps = ${steps};\n` },
		];
		const compiler = createBlockCompiler(nodeSourceHost(folder), BUILD_ID);
		const mismatches: string[] = [];
		for (const [index, steps] of ["['knobs']", "['knobs', 'feet']"].entries()) {
			const step = files(steps);
			const incremental = await compiler.compile(step);
			const difference = firstDifference(incremental, await compileFiles(step, BUILD_ID, nodeSourceHost(folder)));
			if (difference) mismatches.push(`step ${index}: ${difference}`);
		}
		expect(mismatches).toEqual([]);
	}, 120_000);

	it('transforms only the edited file and what Markless invalidation names', async () => {
		const reaches = shipped.filter((block) =>
			block.files.some((file) => file.code.includes('@markless/ui')),
		);
		expect(reaches.length).toBeGreaterThan(0);
		for (const block of reaches) {
			const compiler = createBlockCompiler(nodeSourceHost(folder), BUILD_ID);
			const starter = await compiler.compile(block.files);
			expect(starter.ok).toBe(true);
			const cold = compiler.lastBuild.transformed.length;
			const entry = block.files[0]!;
			const edited = editText(entry.code);
			expect(edited).toBeDefined();
			const outcome = await compiler.compile(withFile(block.files, entry.name, edited!));
			expect(outcome.ok).toBe(true);
			const { transformed, invalidated } = compiler.lastBuild;
			const path = `${folder}/${entry.name}`;
			const named = new Set(
				invalidated.map((id) => (id.startsWith('\0') ? id.slice(1) : id)),
			);
			const unexpected = transformed.filter((id) => {
				const key = id.startsWith('\0') ? id.slice(1) : id;
				return key.split('?')[0] !== path && !named.has(key);
			});
			expect(unexpected, block.name).toEqual([]);
			expect(transformed.length, block.name).toBeGreaterThan(0);
			expect(transformed.length, block.name).toBeLessThan(cold);
		}
	}, 120_000);
});

describe('trial pages', () => {
	it.runIf(trial.length > 0)('build every <Code> block cold to modules or diagnostics', async () => {
		const failures: string[] = [];
		for (const block of trial) {
			try {
				const outcome = await compileFiles(block.files, BUILD_ID, nodeSourceHost(folder));
				if (!outcome.ok && outcome.diagnostics.length === 0) failures.push(`${block.name}: no modules and no diagnostics`);
			} catch (error) {
				failures.push(`${block.name}: ${String(error)}`);
			}
		}
		expect(failures).toEqual([]);
	}, 120_000);
});
