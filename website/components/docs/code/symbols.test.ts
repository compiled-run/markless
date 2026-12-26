import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyzeModule as analyze } from '../../../../packages/compiler/src/js-ast.ts';
import { describe, expect, it } from 'vitest';
import { findCodeBlocks } from '../../../tooling/code-blocks.ts';
import { PAGES_DIR, shippedPages } from '../../../tooling/docs-pages.ts';
import { createCompleter } from './completion-facts.ts';
import type { CodeFile, RenameAnswer } from './protocol.ts';

const app = `import { state } from '@markless/core';
import Badge, { tone, size as big } from './badge.tsui';

export default function App() @{
	let count = state(0);
	const label = tone + big;

	<div>
		<Badge value={count} />
		<button onClick={() => count++}>{label} {count}</button>
		@for (const count of [1, 2]; key count) {
			<i>{count}</i>
		}
	</div>
}
`;
const badge = `export const tone = 'red';
export const size = 2;

export default function Badge({ value }: { value: number }) @{
	<b class={tone}>{value} {size}</b>
}
`;
const files: CodeFile[] = [
	{ name: 'app.tsui', code: app },
	{ name: 'badge.tsui', code: badge },
];

const at = (source: string, needle: string, delta = 0, nth = 0) => {
	let found = -1;
	for (let index = 0; index <= nth; index++) found = source.indexOf(needle, found + 1);
	if (found < 0) throw new Error(`${needle} is not in the source`);
	return found + delta;
};

function rename(file: string, offset: number, name: string, given: readonly CodeFile[] = files) {
	const completer = createCompleter();
	completer.observe(given);
	return completer.rename(file, offset, name, given);
}

/** The files after a rename's edits, by name. */
function applied(answer: RenameAnswer, given: readonly CodeFile[] = files): Record<string, string> {
	if (!('edits' in answer)) throw new Error(answer.refused);
	const out: Record<string, string> = Object.fromEntries(given.map((file) => [file.name, file.code]));
	for (const edit of answer.edits) out[edit.file] = out[edit.file]!.slice(0, edit.start) + edit.value + out[edit.file]!.slice(edit.end);
	return out;
}

describe('go to definition', () => {
	const definition = (file: string, offset: number) => {
		const completer = createCompleter();
		completer.observe(files);
		return completer.definition(file, offset, files);
	};
	const text = (found: ReturnType<typeof definition>) =>
		found && files.find((file) => file.name === found.file)!.code.slice(found.start, found.end);

	it('jumps from a use to the name’s declaration in the same file', () => {
		const found = definition('app.tsui', at(app, 'count}', 1));
		expect(found).toMatchObject({ file: 'app.tsui', start: at(app, 'count = state') });
		expect(text(found)).toBe('count');
	});

	it('reads the inner declaration where one name shadows another', () => {
		expect(definition('app.tsui', at(app, 'count}</i>', 1))).toMatchObject({ start: at(app, 'count of') });
	});

	it('follows an import into the block file that declares it, through an alias too', () => {
		expect(definition('app.tsui', at(app, '<Badge', 2))).toMatchObject({ file: 'badge.tsui', start: at(badge, 'Badge(') });
		expect(definition('app.tsui', at(app, 'tone +', 1))).toMatchObject({ file: 'badge.tsui', start: at(badge, 'tone =') });
		expect(definition('app.tsui', at(app, 'big;', 1))).toMatchObject({ file: 'badge.tsui', start: at(badge, 'size =') });
	});

	it('stops at the import for a package’s name, and answers nothing off a name', () => {
		expect(definition('app.tsui', at(app, 'state(0)', 1))).toMatchObject({ file: 'app.tsui', start: at(app, 'state }') });
		expect(definition('app.tsui', at(app, '<div>', 1))).toBeNull();
	});
});

describe('rename', () => {
	it('renames a local and every use of it, leaving a shadowing name alone', () => {
		const out = applied(rename('app.tsui', at(app, 'count++', 1), 'clicks'));
		expect(out['app.tsui']).toContain('let clicks = state(0);');
		expect(out['app.tsui']).toContain('<Badge value={clicks} />');
		expect(out['app.tsui']).toContain('{label} {clicks}</button>');
		expect(out['app.tsui']).toContain('@for (const count of [1, 2]; key count)');
		expect(out['app.tsui']).toContain('<i>{count}</i>');
		expect(out['badge.tsui']).toBe(badge);
	});

	it('writes one edit per file, so the editor makes one undo step per file', () => {
		const answer = rename('badge.tsui', at(badge, 'tone ='), 'hue');
		if (!('edits' in answer)) throw new Error(answer.refused);
		expect(answer.edits.map((edit) => edit.file).sort()).toEqual(['app.tsui', 'badge.tsui']);
	});

	it('renames an export and the files that import it by that name, from either end', () => {
		for (const [file, offset] of [
			['badge.tsui', at(badge, 'tone =')],
			['app.tsui', at(app, 'tone +')],
		] as const) {
			const out = applied(rename(file, offset, 'hue'));
			expect(out['badge.tsui']).toContain("export const hue = 'red';");
			expect(out['badge.tsui']).toContain('<b class={hue}>');
			expect(out['app.tsui']).toContain("import Badge, { hue, size as big } from './badge.tsui';");
			expect(out['app.tsui']).toContain('const label = hue + big;');
		}
	});

	it('keeps an alias: renaming the export changes only the imported name, renaming the alias only the local', () => {
		const exported = applied(rename('badge.tsui', at(badge, 'size ='), 'scale'));
		expect(exported['app.tsui']).toContain('{ tone, scale as big }');
		expect(exported['app.tsui']).toContain('tone + big');
		const alias = applied(rename('app.tsui', at(app, 'big;'), 'large'));
		expect(alias['app.tsui']).toContain('{ tone, size as large }');
		expect(alias['app.tsui']).toContain('tone + large');
		expect(alias['badge.tsui']).toBe(badge);
	});

	it('renames a default import’s local name only', () => {
		const out = applied(rename('app.tsui', at(app, '<Badge', 1), 'Pill'));
		expect(out['app.tsui']).toContain("import Pill, { tone, size as big } from './badge.tsui';");
		expect(out['app.tsui']).toContain('<Pill value={count} />');
		expect(out['badge.tsui']).toBe(badge);
	});

	it('refuses a package’s name, a name that is not one, and a name that would change what other code reads', () => {
		expect(rename('app.tsui', at(app, 'state(0)', 1), 'watch')).toHaveProperty('refused');
		expect(rename('app.tsui', at(app, 'count++', 1), '2x')).toHaveProperty('refused');
		expect(rename('app.tsui', at(app, 'count++', 1), 'label')).toHaveProperty('refused');
		expect(rename('app.tsui', at(app, '<div>', 1), 'x')).toHaveProperty('refused');
	});

	it('refuses a name that would capture another name’s uses, though the result parses', () => {
		const code = `const total = 1;\nexport function sum() {\n\tconst part = 2;\n\treturn total + part;\n}\n`;
		const given = [{ name: 'sum.ts', code }];
		expect(rename('sum.ts', at(code, 'part ='), 'total', given)).toEqual({ refused: expect.stringContaining('would change what the code means') });
		expect(applied(rename('sum.ts', at(code, 'part ='), 'piece', given), given)['sum.ts']).toContain('return total + piece;');
	});

	it('renames only the name of a typed parameter, keeping its type', () => {
		const code = `export function late(\n\tcount: number,\n\tevent?: SubmitEvent,\n): number {\n\tevent?.preventDefault();\n\treturn count - 1;\n}\n`;
		const given = [{ name: 'late.ts', code }];
		const out = applied(rename('late.ts', at(code, 'count - 1'), 'n', given), given)['late.ts'];
		expect(out).toBe(code.replace('count: number', 'n: number').replace('count - 1', 'n - 1'));
		expect(applied(rename('late.ts', at(code, 'event?.'), 'e', given), given)['late.ts']).toContain('\te?: SubmitEvent,');
	});

	it('says a name already used here is already used, not that it is no name', () => {
		const code = `export function pair() {\n\tconst first = 1;\n\tconst second = 2;\n\treturn first + second;\n}\n`;
		const given = [{ name: 'pair.ts', code }];
		expect(rename('pair.ts', at(code, 'first +'), 'second', given)).toEqual({ refused: expect.stringContaining('already used') });
		expect(rename('pair.ts', at(code, 'first +'), '2x', given)).toEqual({ refused: expect.stringContaining('cannot be a name') });
	});

	it('refuses a name that is also a property key, as in { value }, rather than change which property it names', () => {
		expect(rename('badge.tsui', at(badge, 'value}'), 'amount')).toEqual({ refused: expect.stringContaining('property name') });
	});

	it('says where a rename would start, and that a tag, an attribute or a keyword cannot be renamed', () => {
		const completer = createCompleter();
		completer.observe(files);
		expect(completer.renameable('app.tsui', at(app, 'count++', 2), files)).toMatchObject({ start: at(app, 'count++'), end: at(app, 'count++') + 5, name: 'count' });
		for (const offset of [at(app, '<div>', 2), at(app, 'onClick', 2), at(app, 'export default', 2), at(app, 'state(0)', 1)])
			expect(completer.renameable('app.tsui', offset, files)).toHaveProperty('refused');
	});
});

describe('go to definition on a typed parameter', () => {
	it('selects only the name, not its type', () => {
		const code = `export function late(count: number): number {\n\treturn count;\n}\n`;
		const completer = createCompleter();
		completer.observe([{ name: 'late.ts', code }]);
		const place = completer.definition('late.ts', at(code, 'count;'), [{ name: 'late.ts', code }])!;
		expect(code.slice(place.start, place.end)).toBe('count');
	});
});

describe('rename of every name in every <Code> sample on the site', () => {
	const pages = shippedPages();
	const blocks = pages.flatMap((page) =>
		findCodeBlocks(readFileSync(join(PAGES_DIR, page), 'utf8'), page).map((block, index) => ({
			where: `${page} #${index}`,
			files: block.files.map((file) => ({ name: file.name, code: file.code })),
		})),
	);
	const script = (name: string) => name.endsWith('.tsui') || name.endsWith('.ts');
	// Refusals that are right: a package's name, and a name that is also a property key.
	const RIGHTLY_REFUSED = ['comes from', 'property name'];

	/** Whether `after` is `before` with only whole `from` names, each a name node of `before`, written as `to`. */
	function onlyNamesChanged(before: string, after: string, from: string, to: string, path: string): boolean {
		const module = analyze(before, { path });
		let i = 0;
		let j = 0;
		while (i < before.length || j < after.length) {
			if (before[i] === after[j] && !(before.startsWith(from, i) && after.startsWith(to, j) && before.slice(i, i + from.length) !== after.slice(j, j + from.length))) {
				i++;
				j++;
				continue;
			}
			const node = module.nodeAt(i) as unknown as { type: string; start: number; name?: string } | null;
			if (!before.startsWith(from, i) || !after.startsWith(to, j) || node?.start !== i || node.name !== from) return false;
			i += from.length;
			j += to.length;
		}
		return true;
	}

	it('finds the samples', () => {
		expect(blocks.length).toBeGreaterThan(40);
	});

	// Every sample on the site takes 5 to 6 s on an M5 Pro, longer on a CI machine.
	it('renames each name exactly, so the files parse, only that name changes, and renaming back restores every byte', () => {
		const failures: string[] = [];
		let renamed = 0;
		let fresh = 0;
		for (const { where, files: given } of blocks) {
			if (!given.some((file) => file.name.endsWith('.tsui'))) continue;
			for (const file of given.filter((entry) => script(entry.name))) {
				const module = analyze(file.code, { path: `/${file.name}` });
				if (module.diagnostics.length > 0) continue;
				for (const binding of module.bindings) {
					const declared = binding.declarations[0] as unknown as { start: number } | undefined;
					if (!declared || binding.scope.kind === 'global') continue;
					// A capitalised name stays capitalised: a lower-case tag is an HTML element, not the component.
					const name = `${binding.name[0] === binding.name[0]!.toUpperCase() ? 'Zq' : 'zq'}${fresh++}`;
					const label = `${where} ${file.name} ${binding.name}`;
					const answer = rename(file.name, declared.start, name, given);
					if ('refused' in answer) {
						if (!RIGHTLY_REFUSED.some((reason) => answer.refused.includes(reason))) failures.push(`${label}: refused: ${answer.refused}`);
						continue;
					}
					const out = applied(answer, given);
					const next = given.map((entry) => ({ name: entry.name, code: out[entry.name]! }));
					for (const entry of next) {
						const before = given.find((old) => old.name === entry.name)!.code;
						if (script(entry.name) && analyze(entry.code, { path: `/${entry.name}` }).diagnostics.length > 0) failures.push(`${label}: ${entry.name} does not parse`);
						if (script(entry.name) && !onlyNamesChanged(before, entry.code, binding.name, name, `/${entry.name}`))
							failures.push(`${label}: ${entry.name} changed more than the name`);
					}
					const home = next.find((entry) => script(entry.name) && analyze(entry.code, { path: `/${entry.name}` }).bindings.some((found) => found.name === name));
					const back = home && analyze(home.code, { path: `/${home.name}` }).bindings.find((found) => found.name === name);
					const start = (back?.declarations[0] as unknown as { start: number } | undefined)?.start;
					if (!home || start === undefined) {
						failures.push(`${label}: the new name has no declaration`);
						continue;
					}
					const undone = rename(home.name, start, binding.name, next);
					if ('refused' in undone) failures.push(`${label}: renaming back was refused: ${undone.refused}`);
					else {
						const restored = applied(undone, next);
						for (const entry of given) if (restored[entry.name] !== entry.code) failures.push(`${label}: renaming back did not restore ${entry.name}`);
					}
					renamed++;
				}
			}
		}
		expect(failures).toEqual([]);
		expect(renamed).toBeGreaterThan(300);
	}, 60_000);
});
