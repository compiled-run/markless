import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

// A block the browser draws with a component in it reads its owner's props from the served page.

const compile = async (component: string, options: Partial<Parameters<typeof compileTsrxModule>[0]> = {}) => {
	const box = await compileTsrxModule({
		filename: 'src/box.tsui',
		source: 'export default function Box({ children, ...rest }) @{ <div {...rest}>{children}</div> }',
		symbols: [],
	});
	return compileTsrxModule({
		filename: 'src/Late.tsui',
		source: `import { state } from '@markless/core';
import Box from './box.tsui';
${component}`,
		importedModuleInterfaces: { './box.tsui': box.moduleGraphInterface },
		symbols: [],
		...options,
	});
};

const seeds = async (component: string): Promise<unknown> => {
	const source = (await compile(component)).publicRenderModule.ssrModuleSource;
	return JSON.parse(/marklessSsrProps, (\[\{"graphNodeId":"prop:props".*?\}\])[,)]/.exec(source)?.[1] ?? 'null');
};

const late = (signature: string, block: string) => `export function Late(${signature}) @{
	let shown = state(false);
	<section><button onClick={() => (shown = true)}>show</button>@if (shown) { ${block} }</section>
}`;

test('a prop a component in the block is handed, or shows in its children, is kept', async () => {
	expect(await seeds(late('{ label, hint, unused }', '<Box title={hint}>{label}</Box>'))).toEqual([
		{ graphNodeId: 'prop:props', keys: [], deriveKeys: ['hint', 'label'] },
	]);
});

test('a prop read inside an expression or a nested block is kept', async () => {
	expect(
		await seeds(late('{ label, hint, open }', '<Box title={`${hint}!`}>@if (open) { <Box>{label}</Box> }</Box>')),
	).toMatchObject([{ deriveKeys: ['hint', 'open', 'label'] }]);
});

test('a spread keeps every prop but the ones taken out of it', async () => {
	expect(await seeds(late('{ label, ...rest }', '<Box {...rest}>x</Box>'))).toEqual([
		{ graphNodeId: 'prop:props', keys: [], restWithout: ['label'] },
	]);
});

test('a small component of the same file, built into the block, keeps what it is handed', async () => {
	const named = 'function Named({ name, tone }) @{ <b title={tone}>{name}</b> }\n';
	expect(await seeds(named + late('{ label, hint, unused }', '<p><Named name={label} tone={hint} /></p>'))).toEqual([
		{ graphNodeId: 'prop:props', keys: [], deriveKeys: ['label', 'hint'] },
	]);
	expect(await seeds(`${named}export function Late({ label, open }) @{ <section>@if (open) { <p><Named name={label} /></p> }</section> }`)).toBeNull();
});

test('two spreads keep what either hands on', async () => {
	expect(await seeds(late('props', '<Box {...props}>x</Box>'))).toMatchObject([{ restWithout: [] }]);
});

test('a block that is only drawn by the server, or draws no component, keeps nothing more', async () => {
	expect(await seeds('export function Late({ label, ...rest }) @{ <Box {...rest}>{label}</Box> }')).toBeNull();
	expect(await seeds(late('{ label, unused, ...rest }', '<b>{label}</b>'))).toMatchObject([{ keys: ['label'] }]);
});

test('a component that hands its props on publishes what the block below it reads', async () => {
	const { moduleGraphInterface } = await compile(`${late('{ label, ...rest }', '<Box {...rest}>{label}</Box>')}
export function Around({ tone, ...rest }) @{ <Late {...rest} /> }
export function Named({ name, hint, unused }) @{ <Late label={name} title={hint} /> }`);
	const published = (name: string) => {
		const component = moduleGraphInterface.render.components.find((entry) => entry.componentName === name);
		return [component?.derivedProps, component?.derivedRestWithout];
	};
	expect(published('Late')).toEqual([['label'], ['label']]);
	expect(published('Around')).toEqual([['label'], ['tone', 'label']]);
	expect(published('Named')).toEqual([['name', 'hint'], undefined]);
});

test('a prop only the server may read is refused in a spread the browser draws', async () => {
	const codes = async (signature: string) =>
		collectTsrxModuleDiagnostics(
			await compile(late(signature, '<Box {...rest}>x</Box>'), {
				serverOnlyProps: [{ exportName: 'Late', propName: 'secret', description: 'what only the server may see' }],
			}),
		).flatMap(({ code, severity }) => (severity === 'error' ? [code] : []));
	expect(await codes('{ label, ...rest }')).toEqual(['MARKLESS_SERVER_ONLY_PROP_BROWSER_READ']);
	expect(await codes('{ secret, ...rest }')).toEqual([]);
});
