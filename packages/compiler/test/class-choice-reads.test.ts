import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

const compile = async (attribute: string) => {
	const result = await compileTsrxModule({
		filename: 'src/page.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';
export default function Page() @{
	let on = state(false);
	let order = state({ paid: false });
	const open = () => on;
	const named = (name) => name + on;
	const mark = on ? 'x' : '';
	<main><b ${attribute}>x</b><button onClick={() => { on = !on; order = { paid: on }; }}>Turn</button></main>
}
`,
	});
	return {
		diagnostics: collectTsrxModuleDiagnostics(result).map((diagnostic) => diagnostic.code),
		targets: result.protocolView.domUpdates.map((update) => update.target),
	};
};

for (const chosen of ['open()', '!open()', 'open() && on', "named('a')", 'order?.paid', 'on!'])
	test(`class={${chosen} ? … : …} is updated as a choice of two names`, async () => {
		expect(await compile(`class={${chosen} ? 'yes' : 'no'}`)).toEqual({
			diagnostics: [],
			targets: [expect.objectContaining({ kind: 'class', trueValue: 'yes', falseValue: 'no' })],
		});
	});

test('a class chosen by a const over state is updated as a whole value', async () => {
	const { diagnostics, targets } = await compile("class={mark ? 'yes' : 'no'}");
	expect(diagnostics).toEqual([]);
	expect(targets).toEqual([{ kind: 'class' }]);
});

for (const attribute of ['title', 'style', 'hidden', 'data-open', 'aria-label'])
	test(`${attribute} follows the same tests`, async () => {
		for (const chosen of ['open()', 'order?.paid', 'mark']) {
			const { diagnostics, targets } = await compile(`${attribute}={${chosen} ? 'yes' : 'no'}`);
			expect(diagnostics).toEqual([]);
			expect(targets).toHaveLength(1);
		}
	});
