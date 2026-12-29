import { expect, test } from 'vitest';
import { transformTsrxModule } from '../src/transform.ts';

const failure = (
	code: string,
	shown: string,
	environment: 'client' | 'server' = 'server',
	pressed = ' onClick={() => { on = !on; }}',
) =>
	transformTsrxModule({
		filename: '/app/src/page.tsui',
		buildId: 'outside-test',
		environment,
		canonicalRenderData: true,
		source: `import { state } from '@markless/core';
import { Badge } from './badge.tsui';
${code}
export default function Page() @{
	let on = state(true);
	<main${pressed}>${shown}</main>
}
`,
	}).then(
		() => 'builds',
		(error: Error) => error.message,
	);
const LOGO = 'const logo = <b>hi</b>;';

test.each([
	['shown', LOGO, '{logo}', 'Make `logo` a component: `function Logo() @{ <b>hi</b> }`, and show it with `<Logo />`.'],
	['shown in an @if', LOGO, '@if (on) { <i>{logo}</i> }', 'Make `logo` a component'],
	['exported', `export ${LOGO}`, 'hi', 'Make `logo` a component'],
	['that is a component', 'const mark = <Badge />;', '{mark}', 'Make `mark` a component: `function Mark() @{ <Badge /> }`'],
	['with several elements', 'const pair = <><b>a</b><i>b</i></>;', '{pair}', 'Make `pair` a component: `function Pair() @{ <><b>a</b><i>b</i></> }`'],
	['in a list', 'const all = [<b>one</b>, <i>two</i>];', '{all}', 'Put these elements in a component of their own: `function Part() @{ <b>one</b> }`'],
	['in an object', 'const icons = { home: <b>h</b> };', '{icons.home}', '`icons` is outside every component'],
	['chosen by a condition', 'const mark = Date.now() ? <b>a</b> : null;', '{mark}', '`mark` is outside every component'],
])('elements in a constant %s are named, with what to write', async (_, code, shown, says) => {
	for (const [environment, pressed] of [['client'], ['server'], ['client', ''], ['server', '']] as const) {
		const message = await failure(code, shown, environment, pressed);
		expect(message).toContain('MARKLESS_TEMPLATE_AS_VALUE: ');
		expect(message).toContain(says);
		expect(message).toContain('/app/src/page.tsui:3:');
		expect(message.match(/MARKLESS_TEMPLATE_AS_VALUE: /g)).toHaveLength(1);
		expect(message).not.toContain('TYPE_STRIP_FAILED');
	}
});

test('elements in other code outside a component are named too', async () => {
	expect(await failure('console.log([<b>one</b>]);\nclass Card { body = <b>two</b>; }', 'hi')).toMatch(
		/This code is outside every component/,
	);
});

test('a constant the browser never needs builds there as before', async () => {
	expect(await failure(LOGO, 'hi', 'client', '')).toBe('builds');
	expect(await failure('const Logo = () => @{ <b>hi</b> };', '<Logo />')).toBe('builds');
});
