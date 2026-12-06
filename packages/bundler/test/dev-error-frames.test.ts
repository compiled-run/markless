import { expect, test } from 'vitest';
import { compileTsrxModule } from '@markless/compiler';
import { createDetailedCompileErrorPayload } from '../src/dev-error/compile-payload.ts';

const root = '/work/site';
const term = `export function Marks({ marks }) @{
	<>
		@for (const mark of marks; key mark.key) {
			@if (mark.code) { <code>{mark.text}</code> } @else { <>{mark.text}</> }
		}
	</>
}
`;
const subtitle = `import { Marks } from './term.tsrx';
export default function Subtitle({ marks }) @{
	<p>
		<Marks marks={marks} />
	</p>
}
`;

async function payload() {
	const child = await compileTsrxModule({
		filename: `${root}/components/term.tsrx`,
		source: term,
		symbols: [],
	});
	const parent = await compileTsrxModule({
		filename: `${root}/components/subtitle.tsrx`,
		source: subtitle,
		symbols: [],
		importedModuleInterfaces: { './term.tsrx': child.moduleGraphInterface },
	});
	const diagnostics = parent.semanticGraph.diagnostics.filter(
		(entry) => entry.severity === 'error',
	);
	const files: Record<string, string> = {
		[`${root}/components/term.tsrx`]: term,
		[`${root}/components/subtitle.tsrx`]: subtitle,
	};
	return createDetailedCompileErrorPayload({
		filename: `${root}/components/subtitle.tsrx`,
		source: subtitle,
		diagnostics,
		details: 'blocked',
		root,
		readSource: (filename) => files[filename],
	});
}

test('the payload leads with a one-line title and shows the place to change first, the call site second', async () => {
	const [diagnostic] = (await payload()).diagnostics;
	expect(diagnostic?.title).toBe('This component renders a list with no element around it');
	expect(diagnostic?.frames?.map((frame) => [frame.label, frame.path, frame.line])).toEqual([
		['Change this', 'components/term.tsrx', 3],
		['<Marks> used here', 'components/subtitle.tsrx', 4],
	]);
	expect(diagnostic?.frames?.[0]?.filename).toBe(`${root}/components/term.tsrx`);
});

test('tabs are shown two columns wide and the mark covers the @for, not a column shifted by tabs', async () => {
	const [diagnostic] = (await payload()).diagnostics;
	const forLine = diagnostic!.frames![0]!.lines.find((line) => line.number === 3)!;
	expect(forLine.text).toBe('    @for (const mark of marks; key mark.key) {');
	expect(forLine.text.slice(forLine.mark![0], forLine.mark![0] + 4)).toBe('@for');
	expect(forLine.colours).toContainEqual([4, 8, 'control']);
	const used = diagnostic!.frames![1]!.lines.find((line) => line.number === 4)!;
	expect(used.text.slice(used.mark![0], used.mark![1])).toBe('<Marks marks={marks} />');
});

test('the suggested change is the real code before and after', async () => {
	const [diagnostic] = (await payload()).diagnostics;
	const [choice] = diagnostic!.fix!.choices!;
	expect(choice?.label).toBe('<span>');
	expect(choice?.before.map((line) => line.text)).toEqual([
		'    @for (const mark of marks; key mark.key) {',
		'      @if (mark.code) { <code>{mark.text}</code> } @else { <>{mark.text}</> }',
		'    }',
	]);
	expect(choice?.after.map((line) => line.text)).toEqual([
		'    <span>',
		'      @for (const mark of marks; key mark.key) {',
		'        @if (mark.code) { <code>{mark.text}</code> } @else { <>{mark.text}</> }',
		'      }',
		'    </span>',
	]);
	expect(choice?.after[0]?.colours).toContainEqual([5, 9, 'tag']);
});
