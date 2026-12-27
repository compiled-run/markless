import { expect, test } from 'vitest';
import { authoredLine, compileTsrxModule, mapToAuthored, printedOrigins, takeAuthoredMarks } from '../src/index.ts';

const compiled = (source: string, authoredPositions = true) =>
	compileTsrxModule({ filename: '/app/page.tsui', source, symbols: [], authoredPositions });

test('what is marked as written somewhere is what stands there, and nothing marked is left in the code', async () => {
	const source = `import { computed, state } from '@markless/core';

const RATE: number = 2
type Row = { readonly name: string };

function shout(row: Row) {
	return row.name.toUpperCase();
}

export default function Page({ row = { name: 'a' } }: { row?: Row }) @{
	let count = state(1 as number);
	const total = computed(() => {
		return count * RATE;
	});
	const label = [
		row.name,
		'!',
	].join('');

	<main title={shout(row) + count}>
		<p>{label}</p>
		<p>{total}</p>
		<button onClick={() => {
			count = RATE as number;
		}}>set</button>
	</main>
}
`;
	const result = await compiled(source);
	const server = takeAuthoredMarks(result.publicRenderModule.ssrModuleSource);
	const copied = server.origins
		.filter((origin) => origin.copied)
		.map((origin) => {
			const text = server.code.slice(origin.from, origin.to);
			expect(source.startsWith(text, origin.start)).toBe(true);
			return text;
		});
	expect(server.code).not.toContain('@markless:');
	for (const text of ['row.name.toUpperCase()', 'count * RATE', "'!',\n\t].join('')", 'shout(row) + count', 'const RATE: number = 2'])
		expect(copied.some((piece) => piece.includes(text)), text).toBe(true);
	for (const { source: code } of result.symbolModules.modules) expect(code).not.toContain('@markless:');
});

test('places are kept only when they are asked for', async () => {
	const source = `export default function Page() @{\n\tconst a = Math.random();\n\n\t<p>{a}</p>\n}\n`;
	const result = await compiled(source, false);
	expect(result.publicRenderModule.ssrModuleSource).not.toContain('@markless:');
	expect(result.symbolModules.modules.some((module) => module.written)).toBe(false);
});

test('two handlers with the same text each keep their own place', async () => {
	const source = `import { state } from '@markless/core';

export default function Page() @{
	let count = state(0);
	const save = () => { count = 1; };

	<main>
		<button onClick={() => { save(); console.log('saved'); }}>one</button>
		<button onClick={() => { save(); console.log('saved'); }}>two</button>
		<p>{count}</p>
	</main>
}
`;
	const { symbolModules } = await compiled(source);
	const lines = symbolModules.modules
		.filter((module) => module.kind === 'event-handler')
		.map((module) =>
			printedOrigins(module.source, module.written!).map((origin) => source.slice(0, origin.start).split('\n').length),
		);
	expect(lines).toHaveLength(2);
	expect(lines[0]).toContain(8);
	expect(lines[0]).not.toContain(9);
	expect(lines[1]).toContain(9);
	expect(lines[1]).not.toContain(8);
	// The function spliced into both is written once.
	for (const each of lines) expect(each).toContain(5);
});

test('a template string that spans lines is served as written', async () => {
	const { publicRenderModule } = await compiled(
		'export default function Page() @{\n\tconst text = `one\ntwo`;\n\n\t<pre>{text}</pre>\n}\n',
		false,
	);
	expect(publicRenderModule.ssrModuleSource).toContain('`one\ntwo`');
});

test('a map leads to the written line, and to none for code nobody wrote', () => {
	const source = 'zero\none\ntwo';
	const positions = { code: 'made\ntwo', origins: [{ from: 5, to: 8, start: 9, copied: true }] };
	// Printed as it is: line 1 from line 1, line 2 from line 2.
	const { mappings } = mapToAuthored({ mappings: 'AAAA;AACA,EAAE', positions, filename: 'a', source });
	expect(authoredLine(mappings, 1, 1)).toBeUndefined();
	expect(authoredLine(mappings, 2, 1)).toEqual({ line: 3, column: 1 });
	expect(authoredLine(mappings, 2, 3)).toEqual({ line: 3, column: 3 });
});
