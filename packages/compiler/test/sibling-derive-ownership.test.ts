import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

type Definition = {
	readonly name: string;
	readonly initialValues?: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly value: { readonly kind: string };
	}>;
	readonly initialValueKinds?: Readonly<Record<string, string>>;
};

const shapes = [
	{
		file: '/w/src/job-queue.tsui',
		outer: 'JobQueue',
		group: 'QueueGroup',
		row: 'QueueRow',
		list: 'items',
		picked: 'first',
		count: 'count',
		flag: 'pressed',
	},
	{
		file: '/x/parts/shelf.tsui',
		outer: 'Shelf',
		group: 'Stack',
		row: 'Volume',
		list: 'books',
		picked: 'kept',
		count: 'total',
		flag: 'open',
	},
] as const;

// A row the browser builds evaluates only its own component; a sibling's derive run there has none of the captures it was compiled against.
test.each(shapes)(
	'$row carries no derive $group or $outer declares, so a browser-built row never runs one',
	async ({ file, outer, group, row, list, picked, count, flag }) => {
		const source = `
import { computed, state } from '@markless/core';

type Item = { readonly key: string; readonly title: string };

export default function ${outer}({ ${list} }: { readonly ${list}: ReadonlyArray<Item> }) @{
	const ${picked} = computed(() => ${list}.filter((item) => item.key.length % 2 === 0));
	<section>
		<${group} ${list}={${picked}} />
	</section>
}

function ${group}({ ${list} }: { readonly ${list}: ReadonlyArray<Item> }) @{
	const ${count} = computed(() => String(${list}.length));
	<div>
		<h2>{${count}}</h2>
		<ul>
			@for (const item of ${list}; key item.key) {
				<${row} item={item} />
			}
		</ul>
	</div>
}

function ${row}({ item }: { readonly item: Item }) @{
	let ${flag} = state(false);
	<li>
		<button type="button" onClick={() => (${flag} = !${flag})}>{item.title}</button>
	</li>
}
`;
		const compiled = await compileTsrxModule({ filename: file, source, symbols: [] });
		const byName = new Map(
			(compiled.publicRenderModule.componentDefinitions as ReadonlyArray<Definition>).map(
				(definition) => [definition.name, definition],
			),
		);
		const derives = (name: string) =>
			(byName.get(name)?.initialValues ?? [])
				.filter((initial) => initial.value.kind === 'symbol-function')
				.map((initial) => initial.graphNodeId);
		expect(derives(row)).not.toContain(`computed:${picked}`);
		expect(derives(row)).not.toContain(`computed:${count}`);
		expect(derives(group)).toContain(`computed:${count}`);
		expect(derives(group)).not.toContain(`computed:${picked}`);
		expect(derives(outer)).toContain(`computed:${picked}`);
		expect(Object.keys(byName.get(row)?.initialValueKinds ?? {})).not.toContain(
			`computed:${count}`,
		);
	},
);
