import { expect, test, vi } from 'vitest';
import {
	MarklessCompileError,
	formatMarklessSourceFrame,
	normalizeMarklessDevError,
} from '../src/dev-error/index.ts';
import { transformTsrxModule } from '../src/transform.ts';

function transform(filename: string, source: string) {
	return transformTsrxModule({
		filename,
		source,
		buildId: 'diagnostics-test',
	});
}

test('rejects a module with a parse error', async () => {
	const filename = 'src/Counter.tsui';
	const source = `export function Counter({ count }: { count: number }) @{
	<button>{count}</button>>
}`;

	await expect(transform(filename, source)).rejects.toThrow(
		expect.objectContaining({
			message: expect.stringContaining('MARKLESS_COMPILE_BLOCKED'),
		}),
	);
	await expect(transform(filename, source)).rejects.toThrow('MARKLESS_PARSE_ERROR');
	await expect(transform(filename, source)).rejects.toThrow(filename);
});

test('fails the build with the tag, file and line of a component tag nothing declares', async () => {
	const filename = 'src/Aside.tsui';
	const source = `export function Aside() @{
	<aside>
		<MergeIcon size={16} />
	</aside>
}`;
	const failure = await transform(filename, source).then(
		() => undefined,
		(error: Error) => error.message,
	);
	expect(failure).toContain('MARKLESS_COMPONENT_TAG_UNRESOLVED: Cannot resolve `<MergeIcon />`');
	expect(failure).toContain(`${filename}:3:`);
});

test('throws a typed compile error whose structured payload survives Vite prepareError', async () => {
	const filename = 'src/BrokenCard.tsui';
	const source = `export function BrokenCard() @{
	<section>{missing}</section>>
}`;
	let caught: unknown;
	try {
		await transform(filename, source);
	} catch (error) {
		caught = error;
	}

	expect(caught).toBeInstanceOf(MarklessCompileError);
	const error = caught as MarklessCompileError;
	expect(error.payload).toMatchObject({
		version: 1,
		id: filename,
		kind: 'compile',
		details: expect.stringContaining('MARKLESS_COMPILE_BLOCKED'),
		diagnostics: [
			expect.objectContaining({
				code: expect.stringMatching(/^MARKLESS_/),
				filename,
				line: 2,
				column: expect.any(Number),
				frame: expect.stringContaining('> 2 |'),
			}),
		],
	});
	expect(error.message).toBe(error.payload.details);
	expect(error).toMatchObject({
		id: filename,
		plugin: 'markless',
		pluginCode: expect.any(String),
		loc: expect.objectContaining({ file: filename, line: 2, column: expect.any(Number) }),
		frame: expect.stringContaining('> 2 |'),
	});

	const prepared = {
		id: error.id,
		frame: error.frame,
		pluginCode: error.pluginCode,
		loc: error.loc,
	};
	expect(normalizeMarklessDevError(prepared)).toEqual(error.payload);
});

test('formats two context lines and underlines a multiline span to the first line end', () => {
	const source = ['zero', 'one', 'two', 'three target', 'continued', 'five', 'six'].join('\n');
	const start = source.indexOf('target');
	const end = source.indexOf('continued') + 4;
	const frame = formatMarklessSourceFrame(source, { filename: 'src/Frame.tsui', start, end });

	expect(frame).toContain('  2 | one');
	expect(frame).toContain('  3 | two');
	expect(frame).toContain('> 4 | three target');
	expect(frame).toContain('    |       ^^^^^^');
	expect(frame).toContain('  5 | continued');
	expect(frame).toContain('  6 | five');
});

// Converted pages carry megabyte-long lines; a frame that copied them whole held gigabytes on the shadcn port.
test('a frame on a very long line shows a window around the caret', () => {
	const line = `${'a'.repeat(500_000)}target${'b'.repeat(500_000)}`;
	const source = ['before', line, 'after'].join('\n');
	const start = source.indexOf('target');
	const frame = formatMarklessSourceFrame(source, {
		filename: 'src/Long.tsui',
		start,
		end: start + 'target'.length,
	});
	expect(frame.length).toBeLessThan(1_000);
	const lines = frame.split('\n');
	const active = lines.find((text) => text.startsWith('>'))!;
	const caret = lines[lines.indexOf(active) + 1]!;
	expect(active).toContain('target');
	expect(active.indexOf('target')).toBe(caret.indexOf('^'));
	expect(caret).toContain('^^^^^^');
	expect(frame).toContain('  1 | before');
	expect(frame).toContain('  3 | after');
});

test('a compile error serializes its payload only when pluginCode is read', () => {
	const stringify = vi.spyOn(JSON, 'stringify');
	try {
		const error = new MarklessCompileError({
			version: 1,
			id: 'src/Lazy.tsui',
			kind: 'compile',
			diagnostics: [{ code: 'MARKLESS_TEST', message: 'lazy' }],
			details: 'lazy',
		});
		expect(stringify).not.toHaveBeenCalled();
		expect(normalizeMarklessDevError({ pluginCode: error.pluginCode })).toEqual(error.payload);
		expect(error.pluginCode).toBe(error.pluginCode);
	} finally {
		stringify.mockRestore();
	}
});

test('rejects a write to a read-only prop with a source position', async () => {
	const filename = 'src/Counter.tsui';
	const source = `export function Counter({ count }: { count: number }) @{
	<button onClick={() => count++}>{count}</button>
}`;

	await expect(transform(filename, source)).rejects.toThrow(
		/MARKLESS_STATE_READ_ONLY_WRITE:[\s\S]*\(src\/Counter\.tsui:2:\d+\)/,
	);
});

test('continues to transform a clean module', async () => {
	const result = await transform(
		'src/Greeting.tsui',
		`export function Greeting({ name }: { name: string }) @{
			<p>Hello {name}</p>
		}`,
	);

	expect(result.code).toBeTypeOf('string');
	expect(result.code.length).toBeGreaterThan(0);
	expect(result.virtualModules.length).toBeGreaterThan(0);
});

test('continues to transform a helper module with only a warning diagnostic', async () => {
	const result = await transform('src/helper.tsui', 'export const helper = 1;');

	expect(result.code).toBeTypeOf('string');
	expect(result.virtualModules.length).toBeGreaterThan(0);
});

test('rejects an undeclared identifier write even when its diagnostic code also has warning variants', async () => {
	const filename = 'src/MissingWrite.tsui';
	const source = `export function MissingWrite() @{
	<button onClick={() => missing++}>Write</button>
}`;

	await expect(transform(filename, source)).rejects.toThrow('MARKLESS_STATE_UNRESOLVED_WRITE');
});

test('continues to transform a member-expression write carrying a warning diagnostic', async () => {
	const result = await transform(
		'src/HostWrite.tsui',
		`export function HostWrite() @{
			<button onClick={(event) => {
				(event.target as HTMLElement).dataset.done = 'yes';
			}}>Write</button>
		}`,
	);

	expect(result.code).toBeTypeOf('string');
	expect(result.virtualModules.length).toBeGreaterThan(0);
});

test('rejects an alternate-shaped prefix write to a read-only prop', async () => {
	const filename = 'src/Inventory.tsui';
	const source = `export function Inventory({ remaining }: { remaining: number }) @{
	<a onClick={() => --remaining}>{remaining}</a>
}`;

	await expect(transform(filename, source)).rejects.toThrow('MARKLESS_STATE_READ_ONLY_WRITE');
});

// TSUI 0.13 rejects an @pending that does not follow its @try, so the parser names it.
test('an @pending after @catch is named by the parse instead of failing the type strip', async () => {
	const filename = 'src/Search.tsui';
	const source = `import { computed, state } from '@markless/core';

export default function Search() @{
	let query = state('');
	const results = computed(async () => {
		const q = query;
		await null;
		return { q };
	});

	<main>
		@try {
			<ul>{results.q}</ul>
		} @catch (error) {
			<p>{error.message}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}`;

	for (const environment of ['client', 'server'] as const) {
		const build = transformTsrxModule({ filename, source, environment });
		await expect(build).rejects.toThrow(
			'MARKLESS_PARSE_ERROR: @markless/yuku reported: TSUI1012: `@pending` must come right after an `@try` block.',
		);
		await expect(build).rejects.not.toThrow('MARKLESS_TYPE_STRIP_FAILED');
	}
});
