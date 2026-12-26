import { expect, test } from 'vitest';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

const CARDS = `export function First() @{ <i>first</i> }
function Card() @{ <b>card</b> }
const wrap = <T,>(value: T): T => value;
`;

const compile = async (code: string, page = 'export default function Page() @{ <main></main> }') => {
	const [cards, shown] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/cards.tsui', source: CARDS + code, importSource: './cards.tsui' },
		{ filename: 'src/Page.tsui', source: page },
	]);
	return { cards: cards!, page: shown! };
};
const messages = (result: Awaited<ReturnType<typeof compile>>['cards']) =>
	result.semanticGraph.diagnostics.map(({ code, message }) => `${code}: ${message}`);
const heldNames = ({ cards }: Awaited<ReturnType<typeof compile>>) =>
	cards.publicRenderModule.ssrComponentExports?.flatMap(({ exportName, asValue }) =>
		asValue ? [`${exportName} ${asValue}`] : [],
	);

test.each([
	['const list = [Card];', ['Card private']],
	['export { Card };\nconst list = [Card];', ['Card exported']],
	['const pick = () => Card;', ['Card private']],
	['const Row = Card;\nconst list = [Row];', ['Row private']],
	['export function Out() @{ const own = [Card]; <p>{own.length}</p> }', ['Card private']],
	['export { Card };\nexport function Out() @{ const own = [Card]; <p>{own.length}</p> }', []],
	['const Row = Card;\nexport function Out() @{ <p><Row /><Card /></p> }', []],
	['type Kind = typeof Card;\nexport function Out() @{ <p><Card /></p> }', []],
])('%s holds the component as a value: %j', async (code, held) => {
	const result = await compile(code);
	expect(messages(result.cards)).toEqual([]);
	expect(heldNames(result)).toEqual(held);
});

test('another name for an imported component is that component', async () => {
	const { page } = await compile(
		'export { Card };',
		`import { Card } from './cards.tsui';\nconst Row = Card;\nexport default function Page() @{ <main><Row /></main> }`,
	);
	expect(messages(page)).toEqual([]);
	expect(page.semanticGraph.componentEdges).toMatchObject([
		{ childComponentName: 'Card', importSource: './cards.tsui' },
	]);
});

const unknown = (tag: string, holder: string) =>
	`MARKLESS_COMPONENT_TAG_UNRESOLVED: Cannot resolve \`<${tag} />\` because ${holder} makes it with an expression, so the build cannot tell which component it is.`;

test.each([
	['export const Out = wrap(Card);', 'import { Out }', 'Out'],
	['export const Out = Date.now() ? First : Card;', 'import { Out }', 'Out'],
	['export default wrap(Card);', 'import Out', 'Out'],
	['export default { Row: Card };', 'import parts', 'parts.Row'],
	['const parts = { Out: Card };\nexport const { Out } = parts;', 'import { Out }', 'Out'],
])('%s names no component the build can link', async (code, imports, tag) => {
	const { page } = await compile(
		code,
		`${imports} from './cards.tsui';\nexport default function Page() @{ <main><${tag} /></main> }`,
	);
	expect(messages(page)).toEqual([unknown(tag, '`./cards.tsui`')]);
});

test('a tag naming a value of its own file is refused', async () => {
	const { cards } = await compile('const Wrapped = wrap(Card);\nexport function Out() @{ <p><Wrapped /></p> }');
	expect(messages(cards)).toEqual([unknown('Wrapped', 'this file')]);
});

const picking = async (code: string) => {
	const { page } = await compile(
		'export { First, Card };',
		`import { state } from '@markless/core';
import { First, Card } from './cards.tsui';
import * as cards from './cards.tsui';
const list = [First, Card];
const by = { card: Card, deep: { list: [First, Card] } };
${code}`,
	);
	return page;
};

test.each([
	['const One = Card;', 'Card'],
	['const One = list[1];', 'Card'],
	['const One = by.card;', 'Card'],
	["const One = by['card'];", 'Card'],
	['const One = by.deep.list[0];', 'First'],
	['const One = cards.First;', 'First'],
	['const own = [Card]; const One = own[0];', 'Card'],
	['const First = list[1]; const One = First;', 'Card'],
])('a tag naming `%s` in its component draws that component', async (picked, component) => {
	const page = await picking(`export default function Page() @{ ${picked} <main><One /></main> }`);
	expect(messages(page)).toEqual([]);
	expect(page.semanticGraph.componentEdges).toMatchObject([
		{ childComponentName: component, importSource: './cards.tsui' },
	]);
});

test('a constant of the file picked from a list is that component', async () => {
	const page = await picking('const One = list[1];\nexport default function Page() @{ <main><One /></main> }');
	expect(messages(page)).toEqual([]);
	expect(page.semanticGraph.componentEdges).toMatchObject([{ childComponentName: 'Card' }]);
});

test.each([
	['a condition', '{ wide }', 'const One = wide ? Card : First;'],
	['a lookup by a prop', '{ kind }', 'const One = by[kind];'],
	['state', '', 'let on = state(false); const One = on ? Card : First;'],
	['a list the file changes', '', 'list.reverse(); const One = list[0];'],
	['a list spread before it', '', 'const own = [...list, Card]; const One = own[2];'],
	['an entry the list does not have', '', 'const One = list[5];'],
	['a prop holding a component', 'props', 'const One = props.part;'],
	['a let', '', 'let One = Card;'],
])('a tag naming a component picked by %s is refused', async (_, props, picked) => {
	const page = await picking(`export default function Page(${props}) @{ ${picked} <main><One /></main> }`);
	expect(messages(page)).toEqual([
		'MARKLESS_COMPONENT_TAG_UNRESOLVED: Cannot resolve `<One />` because `One` is picked while the page renders, so the build cannot tell which component it is.',
	]);
});

test('a tag naming the item of a list of components is refused', async () => {
	const page = await picking('export default function Page() @{ <main>@for (const One of list; key One.name) { <One /> }</main> }');
	expect(messages(page)).toContainEqual(expect.stringContaining('`One` is picked while the page renders'));
});
