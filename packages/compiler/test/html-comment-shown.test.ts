import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function commentWarnings(body: string) {
	const source = `export function Page() @{\n\tconst name = 'Ada';\n\t<main>\n\t\t${body}\n\t\t<p>{name}</p>\n\t</main>\n}\n`;
	const { semanticGraph } = await compileTsrxModule({ filename: 'pages/index.tsui', source, symbols: [] });
	return semanticGraph.diagnostics.map(({ code, severity, message, primarySpan }) => ({
		code,
		severity,
		message,
		line: source.slice(0, primarySpan?.start).split('\n').length,
	}));
}

const warningAt = (line: number) => ({
	code: 'MARKLESS_HTML_COMMENT_SHOWN',
	severity: 'warning',
	message: 'HTML comments show on the page as text. Write `{/* note */}`.',
	line,
});

test('an HTML comment warns once, on its own line, whatever it holds', async () => {
	expect(await commentWarnings('<!-- note -->')).toEqual([warningAt(4)]);
	expect(await commentWarnings('Hello\n\t\t<!-- <b>old</b> {name} -->')).toEqual([warningAt(5)]);
	expect(await commentWarnings('<!-- a --><!-- b -->')).toEqual([warningAt(4), warningAt(4)]);
});

test('a real comment, and text that means the characters, stay quiet', async () => {
	for (const body of ['{/* note */}', "{'<!-- note -->'}", '<code>&lt;!-- note --&gt;</code>', '<style>/* <!-- */ p { color: red }</style>'])
		expect(await commentWarnings(body), body).toEqual([]);
});
