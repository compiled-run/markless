import { PROTOCOL_ROW_ASYNC_VALUE_SOURCE_PREFIX } from '@markless/serializer';
import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A row's graph holds an async value's snapshot, so a row expression naming one gets its own reader case that reads the value.
const source = (expression: string) => `
import { computed, state } from '@markless/core';

export default function Side() @{
	const data = computed(async () => ({ owner: { username: 'kody' }, items: [{ id: 'a' }] }));
	let mark = state('x');
	<main>
		@try {
			<ul>
				@for (const item of data.items; key item.id) {
					<li><a href={${expression}}>{item.id}</a></li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
	</main>
}`;

const compile = (expression: string) =>
	compileTsrxModule({ filename: 'src/Side.tsrx', source: source(expression), symbols: [] });

const rowSources = (result: Awaited<ReturnType<typeof compile>>) =>
	(result.protocolView.keyedRepeats ?? []).flatMap((repeat) =>
		(repeat.rowTemplate?.attributeSlots ?? []).flatMap((slot) =>
			'source' in slot ? [slot.source] : [],
		),
	);

const reader = (result: Awaited<ReturnType<typeof compile>>) =>
	JSON.stringify(result.publicRenderModule);

test('a row expression naming the async list value reads it at its value under its own key', async () => {
	const expression = "'/' + data.owner.username + '/' + item.id";
	const result = await compile(expression);
	expect(rowSources(result)).toEqual([PROTOCOL_ROW_ASYNC_VALUE_SOURCE_PREFIX + expression]);
	expect(reader(result)).toContain(
		JSON.stringify(
			`case ${JSON.stringify(PROTOCOL_ROW_ASYNC_VALUE_SOURCE_PREFIX + expression)}:return (((data)=>(`,
		).slice(1, -1),
	);
	expect(reader(result)).toContain(
		JSON.stringify('.read("computed:data",["value"])').slice(1, -1),
	);
});

test('a row expression over state keeps its key and gets no extra case', async () => {
	const expression = "'/' + mark + '/' + item.id";
	const result = await compile(expression);
	expect(rowSources(result)).toEqual([expression]);
	expect(reader(result)).not.toContain(PROTOCOL_ROW_ASYNC_VALUE_SOURCE_PREFIX);
});
