import { expect, test } from 'vitest';
import { transformTsrxModule } from '../src/transform.ts';

const compiled = (body: string, markup: string) =>
	transformTsrxModule({
		filename: '/app/src/page.tsui',
		buildId: 'awaited-test',
		environment: 'client',
		canonicalRenderData: true,
		source: `import { computed, state } from '@markless/core';
import { load } from './load.ts';
export default async function Page() @{
	${body}
	<main>${markup}</main>
}
`,
	});
const failure = (...of: Parameters<typeof compiled>) =>
	compiled(...of).then(
		() => 'builds',
		(error: Error) => error.message,
	);
const GOT = 'const got = await load();';

test.each([
	['shown as text', GOT, '<b>{got.length}</b>', 'got'],
	['shown in an attribute', GOT, '<b title={got[0]}>x</b>', 'got'],
	['shown through another value', `${GOT} const size = got.length;`, '<b>{size}</b>', 'got'],
	['taken apart', 'const [first] = await load();', '<b>{first}</b>', 'first'],
	['listed', GOT, '<b>@for (const g of got; key g) { <i>{g}</i> }</b>', 'got'],
	['read by a handler', `${GOT} let n = state(0);`, '<button onClick={() => { n = got.length; }}>{n}</button>', 'got'],
	['read by a computed', `${GOT} const size = computed(() => got.length);`, '<b>{size}</b>', 'got'],
	['read in a part that comes and goes', `${GOT} let on = state(true);`, '<b onClick={() => { on = !on; }}>@if (on) { <i>{got.length}</i> }</b>', 'got'],
	['a state starts from', 'let names = state(await load());', '<b>{names.length}</b>', 'names'],
])('an awaited value %s is named, with what to write', async (_, body, markup, name) => {
	const message = await failure(body, markup);
	expect(message).toContain(`MARKLESS_AWAITED_VALUE_IN_BODY: Make \`${name}\` a \`computed(async () => ...)\` and show it inside a \`@try\`.`);
	expect(message).toContain('/app/src/page.tsui:4:');
	expect(message.match(/MARKLESS_AWAITED_VALUE_IN_BODY: /g)).toHaveLength(1);
	expect(message).not.toMatch(/TYPE_STRIP_FAILED|could not read its source/);
});

test('a value waited for in the markup is named by what it calls', async () => {
	expect(await failure('', '<b>{(await load()).length}</b>')).toContain('Move `await load()` into a `computed(async () => ...)`');
});

test.each([
	['nothing reads', GOT, '<b>x</b>'],
	['a later statement puts in a variable', 'let got: string[] = []; got = await load();', '<b>{got.length}</b>'],
	['fills a list', 'const all: string[] = []; for (const x of await load()) all.push(x);', '<b>{all.length}</b>'],
	['a handler waits for', '', '<button onClick={async () => { const got = await load(); console.log(got); }}>x</button>'],
])('an awaited value %s builds as before', async (_, body, markup) => {
	expect(await failure(body, markup)).toBe('builds');
});

test('a component only the server renders may wait and show the value', async () => {
	await expect(
		transformTsrxModule({
			filename: '/app/src/document.tsui',
			buildId: 'awaited-test',
			environment: 'server',
			source: `import { load } from './load.ts';\nexport default async function Document() @{\n\tconst got = await load();\n\t<html lang={got[0]}><body>x</body></html>\n}\n`,
		}),
	).resolves.toBeDefined();
});
