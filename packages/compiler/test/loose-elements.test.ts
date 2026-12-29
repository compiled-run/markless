import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

const PAGE = 'export default function Page() @{\n\t<main>hi</main>\n}';

async function told(source: string) {
	const result = await compileTsrxModule({ filename: 'src/Page.tsui', source, symbols: [] });
	return collectTsrxModuleDiagnostics(result).map(({ severity, code, message, primarySpan }) => ({
		says: `${severity} ${code}: ${message.split('.')[0]}`,
		at: primarySpan && source.slice(primarySpan.start, primarySpan.end),
	}));
}

test.each([
	['<b>x</b>', '<b>x</b>'],
	['<b>x</b>;', '<b>x</b>'],
	['(<b>x</b>);', '<b>x</b>'],
	['<><b>a</b><i>b</i></>', '<><b>a</b><i>b</i></>'],
	['<Page />', '<Page />'],
	['@if (true) { <b>x</b> }', '@if (true) { <b>x</b> }'],
])('%s at the top of a file, before or after a component, gets a warning', async (loose, at) => {
	for (const source of [`${loose}\n${PAGE}`, `${PAGE}\n${loose}`])
		expect(await told(source)).toEqual([
			{
				says: `warning MARKLESS_ELEMENTS_OUTSIDE_COMPONENT: Move \`${at}\` into a component, or remove them`,
				at,
			},
		]);
});

test('long elements are pointed at, not repeated', async () => {
	const loose = '<p>\n\tlong\n</p>';
	expect(await told(`${loose}\n${PAGE}`)).toEqual([
		{
			says: 'warning MARKLESS_ELEMENTS_OUTSIDE_COMPONENT: Move these elements into a component, or remove them',
			at: loose,
		},
	]);
});

test('elements in a component and other statements of the file get none', async () => {
	expect(await told(`console.log('x');\nconst n = 1 < 2;\nfunction Tag() @{ <b>t</b> }\n${PAGE}`)).toEqual([]);
});
