import { expect, test } from 'vitest';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

const CARDS = `export function First() @{ <i>first</i> }
function Card() @{ <b>card</b> }
const wrap = <T,>(value: T): T => value;
`;

const compile = async (code: string, page = 'export default function Page() @{ <main></main> }') => {
	const [cards, shown] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/cards.tsrx', source: CARDS + code, importSource: './cards.tsrx' },
		{ filename: 'src/Page.tsrx', source: page },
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
		`import { Card } from './cards.tsrx';\nconst Row = Card;\nexport default function Page() @{ <main><Row /></main> }`,
	);
	expect(messages(page)).toEqual([]);
	expect(page.semanticGraph.componentEdges).toMatchObject([
		{ childComponentName: 'Card', importSource: './cards.tsrx' },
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
		`${imports} from './cards.tsrx';\nexport default function Page() @{ <main><${tag} /></main> }`,
	);
	expect(messages(page)).toEqual([unknown(tag, '`./cards.tsrx`')]);
});

test('a tag naming a value of its own file is refused', async () => {
	const { cards } = await compile('const Wrapped = wrap(Card);\nexport function Out() @{ <p><Wrapped /></p> }');
	expect(messages(cards)).toEqual([unknown('Wrapped', 'this file')]);
});
