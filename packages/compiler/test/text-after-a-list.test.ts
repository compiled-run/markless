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

test('a list says when text stands in front of its @empty content, and only then', async () => {
	const result = await compileTsrxModule({
		filename: '/app/src/page.tsui',
		buildId: 'empty-after-text',
		resolverId: 'empty-after-text',
		symbols: [],
		source: `import { state } from '@markless/core';
export default function Page() @{
	let tags = state([] as string[]);
	<main>
		<button onClick={() => { tags.push('a'); }}>Add</button>
		<p>Tags: @for (const tag of tags; key tag) { <i>{tag}</i> } @empty { <i>none</i> }</p>
		<p><b>Tags</b> @for (const tag of tags; key tag) { <i>{tag}</i> } @empty { <i>none</i> }</p>
		<p><b>Tags</b>@for (const tag of tags; key tag) { <i>{tag}</i> } @empty { <i>none</i> }</p>
		<p>Tags: @for (const tag of tags; key tag) { <i>{tag}</i> }</p>
	</main>
}`,
	});
	expect(result.protocolView.keyedRepeats?.map((repeat) => repeat.emptyArm)).toEqual([
		{ html: '<i>none</i>', afterText: true },
		{ html: '<i>none</i>', afterText: true },
		{ html: '<i>none</i>' },
		undefined,
	]);
	const loads = (result.runtimeDemandMap.payloadRecords ?? [])
		.filter((record) => record.kind === 'keyed-repeat')
		.map((record) => record.runtimeModuleIds.includes('web/fns/text-beside-rows'));
	expect(loads).toEqual([true, true, false, false]);
});
