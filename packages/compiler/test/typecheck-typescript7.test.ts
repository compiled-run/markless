import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, vi } from 'vitest';

// Each test spawns TypeScript 7.1 and the content mapper: up to 4.2 s alone at load average 54.
vi.setConfig({ testTimeout: 30_000 });

// The command line a Markless project type-checks with, run as a user runs it: a process over a
// real project, judged by its exit code and the lines it prints.
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const fixtures = join(repoRoot, 'packages/compiler/test/fixtures/typecheck');
const typescript7Tsc = join(repoRoot, 'scripts/typescript-7/node_modules/typescript/bin/tsc');

type Run = { readonly status: number; readonly output: string };

function typecheck(fixture: string): Run {
	const result = spawnSync(
		process.execPath,
		[typescript7Tsc, '--runExternalCode', '--noEmit', '-p', join(fixtures, fixture, 'tsconfig.json')],
		{ cwd: repoRoot, encoding: 'utf8' },
	);
	return { status: result.status ?? -1, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

/** `file(line,column) code` of each error, in the order TypeScript prints them. */
function reportedErrors(output: string): string[] {
	return [...output.matchAll(/^\S*\/(\S+\(\d+,\d+\)): error (\w+):/gm)].map(([, at, code]) => `${at} ${code}`);
}

test('a project whose .tsrx typecheck exits 0', () => {
	const run = typecheck('good');
	expect(run.output).toBe('');
	expect(run.status).toBe(0);
});

test('a type error inside a .tsrx body fails the run, at the authored line and column', () => {
	const run = typecheck('body-error');
	expect(run.output).toContain('body-error/counter.tsrx(9,8): error TS2322');
	expect(run.status).not.toBe(0);
});

test('a wrong prop from a .ts consumer fails the run against the real component signature', () => {
	const run = typecheck('prop-error');
	expect(run.output).toContain('prop-error/consumer.ts(5,32): error TS2322');
	expect(run.status).not.toBe(0);
});

test('a .tsrx the compiler cannot parse fails the run instead of passing unchecked', () => {
	const run = typecheck('unparsable');
	expect(run.output).toContain(
		"unparsable/broken.tsrx(5,3): error TS17002: Expected corresponding JSX closing tag for 'button'.",
	);
	expect(run.status).not.toBe(0);
});

test('document attributes keep their value types', () => {
	const result = typecheck('html-attribute-errors');
	expect(result.status).not.toBe(0);
	expect(result.output).toContain('head.tsrx(3,9): error TS2322');
	expect(result.output).toContain('head.tsrx(4,11): error TS2322');
	expect(result.output).toContain('head.tsrx(4,20): error TS2322');
});

// The compiler lowercases the name after `on`, so both casings bind one listener.
test('standard event casing and numeric attribute strings typecheck', () => {
	const result = typecheck('standard-attribute-spellings');
	expect(result.output).toBe('');
	expect(result.status).toBe(0);
});

test('document and window props typecheck with the event the browser sends and the document or window as currentTarget', () => {
	const result = typecheck('global-events');
	expect(result.output).toBe('');
	expect(result.status).toBe(0);
});

test('a document or window prop naming an event that never reaches that target, or a wrong event field, fails', () => {
	const result = typecheck('global-event-errors');
	expect(result.status).not.toBe(0);
	for (const name of ['onDocumentFocus', 'onWindowSelectionChange', 'onDocumentResize'])
		expect(result.output).toContain(`Property '${name}' does not exist`);
	expect(result.output).toContain(`Property 'clientX' does not exist on type`);
	expect(result.output).toMatch(/Type '(EventTarget & )?Document' is missing the following properties from type 'HTMLParagraphElement'/);
});

test('standard HTML, SVG, ARIA and XML namespace attributes typecheck on the elements that define them', () => {
	const result = typecheck('standard-attributes');
	expect(result.output).toBe('');
	expect(result.status).toBe(0);
});

test('a misspelled attribute, a React rename, or a wrong value for a camelCase spelling still fails', () => {
	const result = typecheck('standard-attribute-misspellings');
	expect(result.status).not.toBe(0);
	for (const name of ['datetiem', 'tabIndx', 'htmlFor', 'className', 'xmlnss', 'strokeWidht', 'startOfset', 'nme'])
		expect(result.output).toContain(`Property '${name}' does not exist`);
	expect(result.output).toContain(`page.tsrx(9,10): error TS2322: Type '"flat"' is not assignable`);
});

test('non-numeric strings in numeric attributes and misspelled events still fail', () => {
	const result = typecheck('attribute-spelling-errors');
	expect(result.status).not.toBe(0);
	expect(result.output).toContain('grid.tsrx(4,8): error TS2322');
	expect(result.output).toContain('grid.tsrx(5,10): error TS2322');
	expect(result.output).toContain("Property 'onKeyDwn' does not exist");
});

test('prefetch is a boolean on an <a> and on a component whose props are an <a>, and an <a> takes route params', () => {
	const result = typecheck('anchor-prefetch');
	expect(result.output).toBe('');
	expect(result.status).toBe(0);
});

test('prefetch on another element, or with a value that is not a boolean, fails', () => {
	const result = typecheck('anchor-prefetch-errors');
	expect(result.status).not.toBe(0);
	expect(result.output).toContain('buttons.tsrx(4,25): error TS2322');
	expect(result.output).toContain('buttons.tsrx(5,15): error TS2322');
});

test('a compiler warning does not fail the check', () => {
	expect(typecheck('compiler-warning').status).toBe(0);
});

test('authored components, @ blocks, element handles, shared values, styles and the document shell typecheck clean', () => {
	const result = typecheck('authoring');
	expect(result.output).toBe('');
	expect(result.status).toBe(0);
});

test('every authoring mistake is reported once, at the authored line and column', () => {
	const result = typecheck('authoring-errors');
	expect(result.status).not.toBe(0);
	expect(reportedErrors(result.output)).toEqual([
		'authoring-types-errors.tsrx(12,11) TS2322',
		'component-props-missing.tsrx(4,3) TS2741',
		'component-props-mistyped.tsrx(4,7) TS2322',
		'component-props.tsrx(4,28) TS2322',
		'construct-typing-error.tsrx(8,17) TS2339',
		'element-handles-errors.tsrx(19,16) TS2339',
		'intrinsic-contract-errors.tsrx(3,8) TS2322',
		'intrinsic-contract-errors.tsrx(4,8) TS2322',
		'intrinsic-contract-errors.tsrx(5,8) TS2322',
		'intrinsic-contract-errors.tsrx(6,11) TS2353',
		'intrinsic-contract-errors.tsrx(7,46) TS2322',
		'intrinsic-contract-errors.tsrx(8,8) TS2322',
		'intrinsic-contract-errors.tsrx(9,11) TS2322',
		'intrinsic-contract-errors.tsrx(10,8) TS2322',
		'intrinsic-contract-errors.tsrx(11,7) TS2322',
		'promise-child.tsrx(2,8) TS2322',
		'style-values.tsrx(3,8) TS2322',
		'style-values.tsrx(4,8) TS2322',
		'style-values.tsrx(5,17) TS2353',
		'style-values.tsrx(6,17) TS2561',
		'style-values.tsrx(7,17) TS2820',
	]);
});

test('a .ts file imports .tsrx modules by name, by default and through a barrel with their real props', () => {
	const result = typecheck('imports');
	expect(result.output).toBe('');
	expect(result.status).toBe(0);
});

test('a .ts file importing a missing .tsrx module or export, or passing a wrong prop, fails', () => {
	const result = typecheck('imports-errors');
	expect(result.status).not.toBe(0);
	expect(reportedErrors(result.output)).toEqual([
		'absent.ts(1,22) TS2307',
		'mistyped.ts(2,10) TS2614',
		'mistyped.ts(6,14) TS2322',
	]);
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
	expect(readFileSync(ELEMENT_ATTRIBUTE_NAMES_FILE, 'utf8')).toBe(generateElementAttributeNamesSource());
	expect(readFileSync(CAMEL_CASE_ATTRIBUTE_NAMES_FILE, 'utf8')).toBe(generateCamelCaseAttributeNamesSource());
});
