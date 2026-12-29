import { expect, test } from 'vitest';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

const parts = `export function Text() @{ <>Ada</> }
export function Value({ name }) @{ <>{name}</> }
export function Nested() @{ <><Text /></> }
export function Slot({ children }) @{ <>{children}</> }
export function Tail() @{ <><b>Ada</b> L</> }
export function Lead() @{ <>L <b>Ada</b></> }
export function Boxed() @{ <b>Ada</b> }
export function Block({ on }) @{ @if (on) { <>Yes</> } @else { <>No</> } }
`;
const page = (line: string) => ({
	filename: 'src/page.tsui',
	source: `import { state } from '@markless/core';
import { Boxed, Lead, Tail, Text } from './parts.tsui';
export function App() @{ let taps = state(0); <main><button onClick={() => taps++}>tap</button><p>${line}</p></main> }
`,
});
const compiled = async (line: string) => {
	const [first, second] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/parts.tsui', importSource: './parts.tsui', source: parts },
		page(line),
	]);
	return {
		facts: first!.moduleGraphInterface.render.components,
		comments: second!.publicRenderModule.renderDataModuleSource!.split('<!---->').length - 1,
	};
};

test('a component says whether it begins or ends in text, for the files that place it', async () => {
	const { facts } = await compiled('');
	expect(
		Object.fromEntries(
			facts.map(({ componentName, startsWithText, endsWithText }) => [
				componentName,
				[startsWithText && 'start', endsWithText && 'end'].filter(Boolean).join(),
			]),
		),
	).toEqual({
		Text: 'start,end',
		Value: 'start,end',
		Nested: 'start,end',
		Slot: 'start,end',
		Tail: 'end',
		Lead: 'start',
		Boxed: '',
		Block: '',
	});
});

test.each([
	['<Text /> {taps}', 1],
	['{taps} <Text />', 1],
	// Between two components the text already has a comment that names it.
	['<Text /> {taps} <Boxed />', 0],
	['<Tail /> {taps}', 1],
	['{taps} <Tail />', 0],
	['{taps} <Lead />', 1],
	['<Lead /> {taps}', 0],
	['<Boxed /> {taps}', 0],
	['<Text /> and more', 0],
])('%s takes %i more comments', async (line, comments) => {
	expect((await compiled(line)).comments).toBe(comments);
});
