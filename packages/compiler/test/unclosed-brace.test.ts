import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function firstError(body: string) {
	const source = `export function Page({ name, names, open }) @{\n\t<main>\n\t\t${body}\n\t</main>\n}\n`;
	const { semanticGraph } = await compileTsrxModule({ filename: 'pages/index.tsui', source, symbols: [] });
	const { code, message, primarySpan } = semanticGraph.diagnostics[0]!;
	return { code, message, at: source.slice(primarySpan!.start), line: source.slice(0, primarySpan!.start).split('\n').length };
}

test.each([
	['<p>Hello {name</p>', '{name</p>', '</p>'],
	['<p>Hello {</p>', '{</p>', '</p>'],
	['<p>{name} and {name </p>', '{name </p>', '</p>'],
	['<b>{names.join("{")</b><i>x</i>', '{names.join', '</b>'],
	['<div><b>{name</b></div>', '{name', '</b>'],
	['<ul>{names.map((one) => <li>{one}</li>)</ul>', '{names.map', '</ul>'],
])('%s points at the brace and says where to close it', async (body, brace, closingTag) => {
	const { code, message, at, line } = await firstError(body);
	expect({ code, message, line }).toEqual({
		code: 'MARKLESS_PARSE_ERROR',
		message: `The \`{\` is never closed. Add \`}\` before \`${closingTag}\`.`,
		line: 3,
	});
	expect(at.startsWith(brace)).toBe(true);
});

test('an attribute left open is not told to close before the closing tag', async () => {
	expect((await firstError('<p class={name>Hi</p>')).message).toBe('The `{` is never closed. Add `}` where its value ends.');
});

test.each(['<p>{/abc\n}</p>', '<p>{name < /b\n}</p>', '<p>{names.filter((one) => /x/az.test(one))}</p>'])(
	'%s keeps what the parser says about its regular expression',
	async (body) => {
		expect((await firstError(body)).message).toMatch(/^@markless\/yuku reported: .*regular expression/);
	},
);
