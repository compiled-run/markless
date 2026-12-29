import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// An app ships the code that sets an element's property in list rows only when a module of it binds such a name.

test.each([
	['<input type="checkbox" indeterminate={on} />', true],
	['<ul>@for (const id of [1, 2]; key id) { <li><audio muted={on} /></li> }</ul>', true],
	['<ul>@for (const on of [true, false]; key on) { <li><input type="checkbox" indeterminate={on} /></li> }</ul>', true],
	['<input type="checkbox" checked={on} />', undefined],
	['<my-box indeterminate={on} />', undefined],
	['<input type="checkbox" indeterminate />', undefined],
])('%s: %s', async (markup, told) => {
	const compiled = await compileTsrxModule({
		filename: '/w/src/page.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';

export function Page() @{
	let on = state(false);
	<main onClick={() => (on = !on)}>${markup}</main>
}
`,
	});
	expect(compiled.moduleGraphInterface.elementProperties).toBe(told);
	for (const map of Object.values(compiled.runtimeDemandMaps)) expect(map.elementProperties).toBe(told);
});
