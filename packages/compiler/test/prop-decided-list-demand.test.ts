import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const list = (setup: string, collection: string) => `
import { state } from '@markless/core';

function Row({ item }) @{
	<li>{item.label}</li>
}

export function Menu({ panel }) @{
	${setup}
	<ul>
		@for (const item of ${collection}; key item.id) {
			<Row item={item} />
		}
	</ul>
}`;

async function demand(source: string) {
	const { runtimeDemandMap } = await compileTsrxModule({ filename: 'src/Menu.tsui', source, symbols: [] });
	return runtimeDemandMap;
}

const asksForRows = (map: { readonly payloadRecords: ReadonlyArray<{ readonly runtimeModuleIds: ReadonlyArray<string> }> }) =>
	map.payloadRecords.some((record) => record.runtimeModuleIds.includes('web/fns/row-component-mint'));

test('component rows drawn from a prop name the prop, and what the list needs while it never changes', async () => {
	const map = await demand(list('', 'panel.cards'));
	expect(asksForRows(map)).toBe(true);
	expect(map.propDecidedRows?.owners).toEqual([{ componentName: 'Menu', props: ['panel'] }]);
	expect(asksForRows(map.propDecidedRows!.map)).toBe(false);
	expect(map.propDecidedRows!.map.unknownRecordModuleIds).toContain('web/fns/row-component-mint');
});

test('component rows drawn from state always ask for the code that builds one', async () => {
	const map = await demand(list("let items = state([{ id: 'a', label: 'A' }]);", 'items'));
	expect(asksForRows(map)).toBe(true);
	expect(map.propDecidedRows).toBeUndefined();
});

test('a module whose start code loads the row code for fields and @ifs says so, also where its own list never changes', async () => {
	const standIns = [{ replaces: 'web/fns/row-component-mint', loads: 'web/fns/row-arm-mint' }];
	const plain = await demand(list('', 'panel.cards'));
	expect(plain.rowStandIns).toBeUndefined();
	const withField = await demand(list('', 'panel.cards').replace('<li>{item.label}</li>', '<li><input />{item.label}</li>'));
	expect(withField.rowStandIns).toEqual(standIns);
	expect(withField.propDecidedRows!.map.rowStandIns).toEqual(standIns);
});
