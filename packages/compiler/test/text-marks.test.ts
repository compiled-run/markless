import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const compile = (body: string, filename = 'src/Page.tsui') =>
	compileTsrxModule({
		filename,
		source: `import { state } from '@markless/core';
import { Card } from './card.tsui';
function Icon() @{ <i>+</i> }
export default function Page(props: { title: string }) @{
	let count = state(0);
	const { site } = { site: 'Home' };
	${body}
}
`,
		symbols: [],
	});

const go = '<button onClick={() => count++}>go</button>';

type Compiled = Awaited<ReturnType<typeof compile>>;
const markup = (result: Compiled) =>
	result.semanticGraph.markup.chunks.flatMap((chunk) => chunk.statics).join('');
const messages = (result: Compiled) =>
	result.semanticGraph.diagnostics.map((diagnostic) => diagnostic.message);

test('an element that can only hold text gets no comment in front of a text', async () => {
	const result = await compile(
		`<main><title>{count} | {props.title}</title><textarea>{site} (home)</textarea>${go}</main>`,
	);
	expect(messages(result)).toEqual([]);
	expect(markup(result)).not.toContain('<!--t:');
	expect(markup(result)).not.toContain('<!---->');
});

test('a title that holds a value worked out once and one that changes stops the build', async () => {
	for (const tag of ['title', 'textarea']) {
		const [message, ...others] = messages(await compile(`<main><${tag}>{site} ({count})</${tag}>${go}</main>`));
		expect(others).toEqual([]);
		expect(message).toContain('`{count}` changes');
		expect(message).toContain('cannot work out `{site}`');
	}
	expect(messages(await compile(`<main><p>{site} ({count})</p>${go}</main>`))).toEqual([]);
	expect(messages(await compile(`<main><title>{props.title} ({count})</title>${go}</main>`))).toEqual([]);
});

test('a title that only props can change is judged by who passes them', async () => {
	const result = await compile(`<main><title>{props.title} | {site}</title>${go}</main>`);
	expect(result.semanticGraph.diagnostics).toMatchObject([
		{ severity: 'warning', decidedByProps: { componentName: 'Page', props: ['title'] } },
	]);
});

test('two files name the same place by different marks', async () => {
	const marks = async (filename: string) =>
		markup(await compile(`<Card>{count}<Icon />${go}</Card>`, filename)).match(/<!--t:[^>]+-->/g);
	const [one, other] = [await marks('src/One.tsui'), await marks('src/Two.tsui')];
	expect(one).toHaveLength(1);
	expect(other).toHaveLength(1);
	expect(one).not.toEqual(other);
	expect(await marks('src/One.tsui')).toEqual(one);
});

test('text in a component that is the page root is followed, or refused as in any other element', async () => {
	const targets = async (text: string) =>
		(await compile(`<Card>${go}<p>x</p>${text}</Card>`)).symbolResolver.symbols.filter(
			(symbol) => symbol.kind === 'dom-update',
		);
	for (const text of ['{count}', '{count + 1}', '{count as number}', '{props.title.trim()}']) expect(await targets(text)).toHaveLength(1);
	const refused = await compile(`<Card>${go}<p>x</p>{[count]}</Card>`);
	const inElement = await compile(`<main>${go}<p>x</p>{[count]}</main>`);
	expect(messages(refused)).toHaveLength(1);
	expect(messages(refused)).toEqual(messages(inElement));
});
