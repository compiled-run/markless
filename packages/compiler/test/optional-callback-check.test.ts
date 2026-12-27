import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// No payload holds a function, so a handler that asks whether an optional callback was passed has to ask its capture slot.
const handlerOf = async (parameters: string, body: string) => {
	const result = await compileTsrxModule({
		filename: 'src/page.tsui',
		source: `import { state } from '@markless/core';
function Field(${parameters}: { name: string; onSave?: (text: string) => void }) @{
	let hits = state(0);
	<button onClick={() => { ${body} }}>{hits}</button>
}
export default function Page() @{
	let log = state('');
	<main><Field name="given" onSave={(text) => { log = text; }} /><Field name="missing" /></main>
}`,
		symbols: [],
	});
	expect(result.semanticGraph.diagnostics).toEqual([]);
	return result.symbolModules.modules.find((module) => module.kind === 'event-handler')?.source;
};

for (const [shape, body] of [
	['if', `if (onSave) onSave('a');`],
	['&&', `onSave && onSave('a');`],
	['early return', `if (!onSave) return; onSave('a');`],
	['!= null', `if (onSave != null) onSave('a');`],
	['written value', `hits = onSave ? 1 : 2; onSave?.('a');`],
	['nested function', `const run = () => { if (onSave) onSave('a'); }; run();`],
] as const)
	for (const [spelling, parameters, code] of [
		['destructured', '{ name, onSave }', body],
		['member', 'props', body.replaceAll('onSave', 'props.onSave')],
	] as const)
		test(`a handler's check for an optional callback asks the callback: ${shape}, ${spelling}`, async () => {
			const source = await handlerOf(parameters, code);
			expect(source).toContain('context.capture.read(');
			expect(source).toContain('context.capture.invoke(');
			expect(source).not.toContain('context.graph.read(');
		});
