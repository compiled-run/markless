import { readFileSync } from 'node:fs';
import { parse as parseTsrx } from '@tsrx/yuku';
import { parse } from 'yuku';
import { expect, test } from 'vitest';
import { EMISSION_PRINT_OPTIONS, printJavaScript } from '../src/passes/emit-codegen.ts';
import { eraseTypes } from '../src/passes/type-erase.ts';
import { TYPE_ERASE_CORPUS, type TypeEraseCase } from './type-erase/corpus.ts';

type Recorded = {
	readonly code: string;
	readonly diagnostics: ReadonlyArray<{ message: string; start: number; end: number }>;
};

const fixtures = JSON.parse(
	readFileSync(new URL('./type-erase/fixtures.json', import.meta.url), 'utf8'),
) as { readonly recordedWith: string; readonly cases: Record<string, Recorded> };

// Where the erased tree prints differently from the old strip printer, with the same meaning.
const FORMATTING_ONLY: Record<string, { readonly code: string; readonly reason: string }> = {
	'type-only imports': {
		code: "import { Value } from 'e';\nimport Def from 'f';\nimport 'g';\nimport 'h';\nimport { UsedAsType } from 'i';\nimport * as ns from 'j';\nlet x;\nconsole.log(Value, Def, ns);",
		reason:
			'`import Def, { type Another }` loses its only named specifier, so the tree holds a default import alone; the strip printer skipped the specifier while printing and left an empty `{  }`. Both import Def from f and nothing else.',
	},
};

function parseCase(entry: TypeEraseCase) {
	return parseTsrx(entry.source, {
		...(entry.lang === 'ts' ? { path: 'module.ts' } : {}),
		preserveParens: false,
	});
}

test('the corpus was recorded from the strip printer this pass replaces', () => {
	expect(fixtures.recordedWith).toBe('@tsrx/yuku 0.8.0 generate({ strip: true })');
	expect(Object.keys(fixtures.cases).sort()).toEqual(
		TYPE_ERASE_CORPUS.map((entry) => entry.name).sort(),
	);
});

test.each(TYPE_ERASE_CORPUS.map((entry) => [entry.name, entry] as const))(
	'%s erases as the strip printer did',
	(name, entry) => {
		const file = parseCase(entry);
		expect(file.diagnostics).toEqual([]);
		const printed = printJavaScript(file.program, EMISSION_PRINT_OPTIONS);
		const recorded = fixtures.cases[name]!;
		expect(
			printed.diagnostics.map(({ message, start, end }) => ({ message, start, end })),
		).toEqual(recorded.diagnostics);
		const formatting = FORMATTING_ONLY[name];
		if (formatting) {
			expect(printed.code).not.toBe(recorded.code);
			expect(printed.code).toBe(formatting.code);
		} else {
			expect(printed.code).toBe(recorded.code);
		}
		expect(parse(printed.code, { lang: entry.lang === 'tsx' ? 'jsx' : 'js' }).diagnostics).toEqual(
			[],
		);
	},
);

// A tree parsed with its parentheses keeps them around an erased cast, as the strip printer did (the committed mobile vectors print `(error).name`).
test('authored parentheses around a cast stay when the tree keeps parentheses', () => {
	const file = parseTsrx(
		'const t = (event as unknown as InputEvent).isComposing;\nconst d = [...(JSON.parse(s) as D[])];',
		{ path: 'module.ts', preserveParens: true },
	);
	expect(printJavaScript(file.program, EMISSION_PRINT_OPTIONS).code).toBe(
		'const t = (event).isComposing;\nconst d = [...(JSON.parse(s))];',
	);
});

test('a tree whose root is itself a cast or a type-only declaration erases instead of throwing', () => {
	const program = parseTsrx('value as number;\ntype A = 1;\ncount!;', { path: 'module.ts' }).program;
	const [cast, alias, nonNull] = program.body as unknown as Array<{ expression?: unknown }>;
	expect(printJavaScript(cast!.expression, EMISSION_PRINT_OPTIONS).code).toBe('value');
	expect(printJavaScript(nonNull!.expression, EMISSION_PRINT_OPTIONS).code).toBe('count');
	expect(printJavaScript(alias, EMISSION_PRINT_OPTIONS)).toMatchObject({ code: '', diagnostics: [] });
});

test('erasure copies the tree and leaves the input as parsed', () => {
	const file = parseTsrx('const a: number = x as number;', { path: 'module.ts' });
	const before = JSON.stringify(file.program);
	const erased = eraseTypes(file.program);
	expect(JSON.stringify(file.program)).toBe(before);
	expect(erased.node).not.toBe(file.program);
	expect(JSON.stringify(erased.node)).not.toContain('TSAsExpression');
});
