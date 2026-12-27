import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function textBeside(children: string) {
	const { semanticGraph, protocolView } = await compileTsrxModule({
		filename: 'src/Tags.tsui',
		source: `import { state } from '@markless/core';
function Card({ children }: { children: unknown }) @{ <section>{children}</section> }
export default function Tags() @{
	let tags = state(['wood']);
	let name = state('Boats');
	<main onClick={() => { tags = []; name = 'Ships'; }}>${children}</main>
}`,
		symbols: [],
	});
	expect(semanticGraph.diagnostics).toEqual([]);
	expect(semanticGraph.markup.chunks.map((chunk) => chunk.statics.join('')).join('\n')).not.toContain('<!---->');
	return protocolView.keyedRepeats?.map((repeat) => repeat.textBeside);
}

const list = '@for (const tag of tags; key tag) { <b>{tag}</b> }';

test('a list says that text follows it, and whether text stands in front too', async () => {
	expect(await textBeside(`<p>${list} and more</p>`)).toEqual(['after']);
	expect(await textBeside(`<p><i>Tags</i>${list}{name}</p>`)).toEqual(['after']);
	for (const markup of [
		`<p>Tags: ${list} and more</p>`,
		`<p>{name}${list}{name}</p>`,
		`<Card>Tags: ${list} and more</Card>`,
		`<p>@if (name) { <>Tags: ${list} and more</> }</p>`,
	])
		expect(await textBeside(markup)).toEqual(['around']);
});

test('a list with no text after it says nothing', async () => {
	expect(await textBeside(`<p>Tags: ${list}</p>`)).toEqual([undefined]);
	expect(await textBeside(`<p>${list}<i>more</i></p>`)).toEqual([undefined]);
	expect(await textBeside(`<p>${list}${list}</p>`)).toEqual([undefined, undefined]);
});
