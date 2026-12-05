import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, vi } from 'vitest';
import {
	MARKLESS_TSRX_COMPILER_WARNING_CODE,
	MARKLESS_TSRX_PARSE_ERROR_CODE,
} from '../src/language.ts';

// Each test spawns markless-tsc (and TypeScript 7.1): up to 4.2 s alone at load average 54, past 5 s in the pre-commit unit lane.
vi.setConfig({ testTimeout: 30_000 });

// markless-tsc is a command line, so it is checked the way a user runs it: as a process,
// on a real project, by the exit code and the text it prints.
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const marklessTsc = join(repoRoot, 'packages/typescript-plugin/src/tsc.ts');
const fixtures = join(repoRoot, 'packages/typescript-plugin/test/fixtures/markless-tsc');
const rawTsc = createRequire(import.meta.url).resolve('typescript/lib/tsc.js');

type Run = { readonly status: number; readonly output: string };

function runMarklessTsc(fixture: string): Run {
	return run([marklessTsc, '-p', join(fixtures, fixture, 'tsconfig.json')]);
}

function runRawTsc(fixture: string): Run {
	return run([rawTsc, '--noEmit', '-p', join(fixtures, fixture, 'tsconfig.json')]);
}

function run(argv: readonly string[]): Run {
	const result = spawnSync(process.execPath, argv, { cwd: repoRoot, encoding: 'utf8' });
	return {
		status: result.status ?? -1,
		output: `${result.stdout ?? ''}${result.stderr ?? ''}`,
	};
}

test('a project whose .tsrx typecheck exits 0', () => {
	const run = runMarklessTsc('good');
	expect(run.output).toBe('');
	expect(run.status).toBe(0);
});

test('a type error inside a .tsrx body fails the run, at the authored line and column', () => {
	const run = runMarklessTsc('body-error');
	// The error is on the `const total: number = label;` line of the authored .tsrx, not
	// somewhere in the generated TSX.
	expect(run.output).toContain('body-error/counter.tsrx(9,8): error TS2322');
	expect(run.status).not.toBe(0);
});

test('a wrong prop from a .ts consumer fails the run against the real component signature', () => {
	const run = runMarklessTsc('prop-error');
	expect(run.output).toContain('prop-error/consumer.ts(5,32): error TS2322');
	expect(run.status).not.toBe(0);
});

test('a .tsrx the compiler cannot parse fails the run instead of passing unchecked', () => {
	const run = runMarklessTsc('unparsable');
	// @tsrx/yuku reports the unclosed tag at the tag itself (@tsrx/core 0.13 reports the end of the template).
	expect(run.output).toContain(
		`unparsable/broken.tsrx(5,2): error TS${MARKLESS_TSRX_PARSE_ERROR_CODE}: Markless TSRX parse error: TSRX1001: Unclosed tag '<button>'.`,
	);
	expect(run.status).not.toBe(0);
});

test('a compiler warning is printed at its authored line and does not fail the run', () => {
	const run = runMarklessTsc('compiler-warning');
	expect(run.output).toContain(
		`compiler-warning/rows.tsrx(6,3): warning TS${MARKLESS_TSRX_COMPILER_WARNING_CODE}: MARKLESS_REPEAT_KEY_IS_INDEX: key i identifies each row of rows by its position`,
	);
	expect(run.status).toBe(0);
});

// The gate this replaces. Each of these projects carries the crutch the repo used to
// carry - a hand-written sidecar or a wildcard `*.tsrx` shim - and raw tsc reports
// nothing, because it never reads a .tsrx. Everything markless-tsc catches above is
// therefore on top of what raw tsc catches, not instead of it.
test('raw tsc is green on the same projects markless-tsc fails', () => {
	expect(runRawTsc('body-error').status).toBe(0);
	expect(runRawTsc('prop-error').status).toBe(0);
});

test('document attributes keep their value types', () => {
	const result = runMarklessTsc('html-attribute-errors');
	expect(result.status).not.toBe(0);
	expect(result.output).toContain('head.tsrx(3,9): error TS2322');
	expect(result.output).toContain('head.tsrx(4,11): error TS2322');
	expect(result.output).toContain('head.tsrx(4,20): error TS2322');
});

// The compiler lowercases the name after `on`, so both casings bind one listener.
test('standard event casing and numeric attribute strings typecheck', () => {
	const result = runMarklessTsc('standard-attribute-spellings');
	expect(result.output).toBe('');
	expect(result.status).toBe(0);
});

test('document and window props typecheck with the event the browser sends and the document or window as currentTarget', () => {
	const result = runMarklessTsc('global-events');
	expect(result.output).toBe('');
	expect(result.status).toBe(0);
});

test('a document or window prop naming an event that never reaches that target, or a wrong event field, fails', () => {
	const result = runMarklessTsc('global-event-errors');
	expect(result.status).not.toBe(0);
	for (const name of ['onDocumentFocus', 'onWindowSelectionChange', 'onDocumentResize'])
		expect(result.output).toContain(`Property '${name}' does not exist`);
	expect(result.output).toContain(`Property 'clientX' does not exist on type`);
	expect(result.output).toMatch(/Type '(EventTarget & )?Document' is missing the following properties from type 'HTMLParagraphElement'/);
});

test('standard HTML, SVG, ARIA and XML namespace attributes typecheck on the elements that define them', () => {
	const result = runMarklessTsc('standard-attributes');
	expect(result.output).toBe('');
	expect(result.status).toBe(0);
});

test('a misspelled attribute, a React rename, or a wrong value for a camelCase spelling still fails', () => {
	const result = runMarklessTsc('standard-attribute-misspellings');
	expect(result.status).not.toBe(0);
	for (const name of ['datetiem', 'tabIndx', 'htmlFor', 'className', 'xmlnss', 'strokeWidht', 'startOfset', 'nme'])
		expect(result.output).toContain(`Property '${name}' does not exist`);
	expect(result.output).toContain(`page.tsrx(9,10): error TS2322: Type '"flat"' is not assignable`);
});

test('the generated document and window event types match the DOM event maps they are generated from', async () => {
	const { generateGlobalEventTypes, GLOBAL_EVENT_TYPES_DTS_FILE, GLOBAL_EVENT_TYPES_COMPILER_FILE } =
		await import('../scripts/generate-global-event-types.ts');
	const generated = generateGlobalEventTypes();
	expect(readFileSync(GLOBAL_EVENT_TYPES_DTS_FILE, 'utf8')).toBe(generated.dts);
	expect(readFileSync(GLOBAL_EVENT_TYPES_COMPILER_FILE, 'utf8')).toBe(generated.compiler);
});

test('the generated attribute names and camelCase spellings match the lists they are generated from', async () => {
	const {
		generateElementAttributeNamesSource,
		generateCamelCaseAttributeNamesSource,
		ELEMENT_ATTRIBUTE_NAMES_FILE,
		CAMEL_CASE_ATTRIBUTE_NAMES_FILE,
	} = await import('../scripts/generate-element-attributes.ts');
	expect(readFileSync(ELEMENT_ATTRIBUTE_NAMES_FILE, 'utf8')).toBe(
		generateElementAttributeNamesSource(),
	);
	expect(readFileSync(CAMEL_CASE_ATTRIBUTE_NAMES_FILE, 'utf8')).toBe(
		generateCamelCaseAttributeNamesSource(),
	);
});

// TypeScript 7.1 cannot load this plugin; it reads .tsrx through @tsrx/content-mapper and the
// strict compiler entry the fixtures' tsconfig names. Both checkers must report the same errors.
const typescript7Tsc = join(repoRoot, 'scripts/typescript-7/node_modules/typescript/bin/tsc');

function runTypescript7(fixture: string): Run {
	return run([
		typescript7Tsc,
		'--runExternalCode',
		'--noEmit',
		'-p',
		join(fixtures, fixture, 'tsconfig.json'),
	]);
}

function reportedErrors(output: string): string[] {
	const compileErrorCode = new RegExp(`^TS${MARKLESS_TSRX_PARSE_ERROR_CODE}$|^TSRX\\d+$`);
	return [...output.matchAll(/^(\S+)\((\d+),(\d+)\): error (TS\d+|TSRX\d+):/gm)]
		.map(([, file, line, column, code]) => {
			const kind = compileErrorCode.test(code) ? 'compile error' : code;
			return `${file}(${line},${column}) ${kind}`;
		})
		.sort();
}

test.each([
	'good',
	'body-error',
	'prop-error',
	'unparsable',
	'html-attribute-errors',
	'standard-attribute-spellings',
	'attribute-spelling-errors',
	'anchor-prefetch',
	'anchor-prefetch-errors',
	'standard-attributes',
	'standard-attribute-misspellings',
	'global-events',
	'global-event-errors',
])('TypeScript 7.1 with the content mapper reports what markless-tsc reports: %s', (fixture) => {
	const typescript5 = runMarklessTsc(fixture);
	const typescript7 = runTypescript7(fixture);
	expect(reportedErrors(typescript7.output)).toEqual(reportedErrors(typescript5.output));
	expect(typescript7.status === 0).toBe(typescript5.status === 0);
});

test('non-numeric strings in numeric attributes and misspelled events still fail', () => {
	const result = runMarklessTsc('attribute-spelling-errors');
	expect(result.status).not.toBe(0);
	expect(result.output).toContain('grid.tsrx(4,8): error TS2322');
	expect(result.output).toContain('grid.tsrx(5,10): error TS2322');
	expect(result.output).toContain("Property 'onKeyDwn' does not exist");
});

test('prefetch is a boolean on an <a> and on a component whose props are an <a>, and an <a> takes route params', () => {
	const result = runMarklessTsc('anchor-prefetch');
	expect(result.output).toBe('');
	expect(result.status).toBe(0);
});

test('prefetch on another element, or with a value that is not a boolean, fails', () => {
	const result = runMarklessTsc('anchor-prefetch-errors');
	expect(result.status).not.toBe(0);
	expect(result.output).toContain('buttons.tsrx(4,25): error TS2322');
	expect(result.output).toContain('buttons.tsrx(5,15): error TS2322');
});
