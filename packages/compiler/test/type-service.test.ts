import { expect, test } from 'vitest';
import ts from 'typescript';
import { compileTsrxForTypeService, compile_to_volar_mappings } from '../src/type-service.ts';

test('compileTsrxForTypeService returns a Volar-shaped AST-backed type-service artifact', () => {
	const source = `import { state } from '@markless/core';
import { Row } from './Row.tsrx';

export function List({ items, emptyLabel }: { items: { id: string; tag: string; label: string; active: boolean; select(index: number): void }[]; emptyLabel: string }) @{
	let selected = state('');
	<section>
		@for (const item of items; index i; key item.id) {
			<{item.tag} class={item.active ? "on" : "off"} onClick={() => { selected = item.id; item.select(i); }}>
				<Row label={item.label}>{selected}</Row>
			</{item.tag}>
		} @empty {
			<span>{emptyLabel}</span>
		}
		<style>
			.row { color: red; }
		</style>
	</section>
}`;

	const result = compileTsrxForTypeService(source, 'List.tsrx', { loose: true });

	expect(result.sourceAst?.type).toBe('Program');
	expect(result.errors).toEqual([]);
	expect(result.code).toContain("import { state } from '@markless/core';");
	expect(result.code).toContain("import { Row } from './Row.tsrx';");
	expect(result.code).toContain('/** @jsxImportSource @markless/typescript-plugin */');
	expect(result.code).toContain('return <section>');
	expect(result.code).toContain('void (item.id)');
	expect(result.code).toContain('class={item.active ? "on" : "off"}');
	expect(result.code).toContain('item.select(i)');
	expect(result.code).toContain('<Row label={item.label}>{selected}</Row>');
	expect(result.code).toContain('<span>{emptyLabel}</span>');
	expect(result.code).not.toContain('<{item.tag}');
	expect(result.code).not.toContain('@empty');
	expect(result.mappings.length).toBeGreaterThan(0);
	expectExactMapping(result, source, 'item.active ? "on" : "off"');
	expectExactMapping(result, source, 'item.select(i)');
	expectExactMapping(result, source, 'selected');
	expectExactMapping(result, source, 'emptyLabel');
	expect(result.cssMappings[0]?.sourceOffsets).toEqual([
		source.indexOf(result.cssMappings[0]?.data?.customData?.content ?? ''),
	]);
	expect(result.cssMappings[0]?.lengths).toEqual([
		result.cssMappings[0]?.data?.customData?.content?.length,
	]);
	expect(result.cssMappings[0]?.data?.customData?.content).toContain('.row { color: red; }');
});

test('a destructured component parameter is declared as props, and each destructured name still maps to its authored position', () => {
	const shapes = [
		`export function Meter({ amount, label: caption = 'Meter', ...rest }: MeterProps) @{\n\t<p {...rest}>{caption}{amount}</p>\n}`,
		`export default function <Row,>([first, second]: readonly Row[] = []) @{\n\t<p>{String(first)}{String(second)}</p>\n}`,
		`export const Chip = <Tone extends string>({ tone }: { readonly tone: Tone }) => @{\n\t<span>{tone}</span>\n};`,
	];
	for (const source of shapes) {
		const result = compileTsrxForTypeService(source, 'Shape.tsrx', { loose: true });
		expect(result.errors).toEqual([]);
		expect(result.code).toMatch(/\(props(: |\?)/);
		expect(result.code).toContain(': typeof props) =>');
		const parsed = ts.transpileModule(result.code, {
			fileName: 'Shape.tsx',
			reportDiagnostics: true,
			compilerOptions: { jsx: ts.JsxEmit.Preserve },
		});
		expect(parsed.diagnostics).toEqual([]);
		const parameter = (result.sourceAst.body[0] as any).declaration;
		const fn =
			parameter.type === 'VariableDeclaration' ? parameter.declarations[0].init : parameter;
		const pattern =
			fn.params[0].type === 'AssignmentPattern' ? fn.params[0].left : fn.params[0];
		const names =
			pattern.type === 'ObjectPattern'
				? pattern.properties.map((property: any) =>
						property.type === 'RestElement'
							? property.argument
							: property.value.type === 'AssignmentPattern'
								? property.value.left
								: property.value,
					)
				: pattern.elements;
		expect(names.length).toBeGreaterThan(0);
		for (const name of names) {
			const mapping = result.mappings.find(
				(candidate) =>
					candidate.sourceOffsets[0] === name.start &&
					candidate.lengths[0] === name.end - name.start,
			);
			expect(mapping, `${name.name} in ${source}`).toBeDefined();
			expect(mapping!.data).toMatchObject({
				navigation: true,
				semantic: true,
				completion: true,
			});
			const generated = result.code.slice(
				mapping!.generatedOffsets[0],
				mapping!.generatedOffsets[0] + mapping!.generatedLengths[0],
			);
			expect(generated).toBe(name.name);
			expect(mapping!.generatedOffsets[0]).toBeGreaterThan(result.code.indexOf('props'));
			expect(mapping!.generatedOffsets[0]).toBeLessThan(
				result.code.indexOf(': typeof props'),
			);
		}
	}
});

test('compile_to_volar_mappings aliases the Markless type-service artifact for TSRX tooling', () => {
	const source = `export function App() @{ <button onClick={() => count++}>{count}</button> }`;

	const result = compile_to_volar_mappings(source, 'App.tsrx', { loose: true });

	expect(result.sourceAst?.type).toBe('Program');
	expect(result.code).toContain('count++');
	expect(result.code).toContain('return <button');
	expectExactMapping(result, source, 'count++');
});

test('compileTsrxForTypeService maps TSRX control-flow expressions through generated code', () => {
	const source = `export function Control({ ready, kind, pending, message, load }: { ready: boolean; kind: 'a' | 'b'; pending: string; message: string; load(): Promise<string> }) @{
	<section>
		@if (ready && kind === 'a') {
			<span>{message}</span>
		} @else {
			<span>{pending}</span>
		}
		@switch (kind) {
			@case 'a': {
				<span>{message.toUpperCase()}</span>
			}
			@default: {
				<span>{pending}</span>
			}
		}
		@try {
			<span>{load().then(Boolean)}</span>
		} @pending {
			<span>{pending}</span>
		} @catch (error) {
			<span>{error.message}</span>
		}
	</section>
}`;

	const result = compileTsrxForTypeService(source, 'Control.tsrx', { loose: true });

	expect(result.errors).toEqual([]);
	expect(result.code).toContain("if (ready && kind === 'a')");
	expect(result.code).toContain('switch (kind)');
	expect(formatParseDiagnostics(result.code)).toEqual([]);
	expect(result.code).not.toContain('@case');
	expect(result.code).toContain('return <section>');
	expectExactMapping(result, source, "ready && kind === 'a'");
	expectExactMapping(result, source, 'message.toUpperCase()');
	expectExactMapping(result, source, 'load().then(Boolean)');
	expectExactMapping(result, source, 'error.message');
});

test('compileTsrxForTypeService returns parseable TSX when a component renders one top-level construct', () => {
	const bodies = {
		if: `@if (props.on) {\n\t\t<b>{props.label}</b>\n\t} @else {\n\t\t<i />\n\t}`,
		for: `@for (const item of props.items) {\n\t\t<b>{item}</b>\n\t}`,
		switch: `@switch (props.label) {\n\t\t@case 'a': {\n\t\t\t<b />\n\t\t}\n\t\t@default: {\n\t\t\t<i />\n\t\t}\n\t}`,
		try: `@try {\n\t\t<b>{props.label}</b>\n\t} @catch (error) {\n\t\t<i />\n\t}`,
		codeBlock: `@{\n\t\tconst shown = props.label.trim();\n\t\t<b>{shown}</b>\n\t}`,
	};
	for (const [construct, body] of Object.entries(bodies)) {
		const source = `export function Shown(props: { on: boolean; label: string; items: string[] }) @{\n\tconst count = props.items.length;\n\t${body}\n}`;

		const result = compileTsrxForTypeService(source, `${construct}.tsrx`, { loose: true });

		expect(result.errors, construct).toEqual([]);
		expect(formatParseDiagnostics(result.code), construct).toEqual([]);
		expectExactMapping(result, source, 'props.items.length');
	}
});

test('compileTsrxForTypeService keeps sibling markup inside control-flow arms parseable', () => {
	const source = `export function Rows({ open, rows }: { open: boolean; rows: { id: string; name: string }[] }) @{
	<table>
		@if (open) {
			const total = rows.length;
			<>
				<caption>{total}</caption>
				<tbody>
					@for (const row of rows; key row.id) {
						<>
							<th>{row.id}</th>
							<td>{row.name}</td>
						</>
					}
				</tbody>
			</>
		}
	</table>
}`;

	const result = compileTsrxForTypeService(source, 'Rows.tsrx', { loose: true });

	expect(result.errors).toEqual([]);
	expect(formatParseDiagnostics(result.code)).toEqual([]);
	expectExactMapping(result, source, 'rows.length');
	expectExactMapping(result, source, 'row.name');
});

test('compileTsrxForTypeService emits the ruled TSX envelopes for child constructs', () => {
	const source = `export function Constructs({ value, items, load }: { value: { kind: 'a'; label: string } | { kind: 'b'; count: number }; items: { id: string }[]; load(): Promise<string> }) @{
	<section>
		@if (value.kind === 'a') {
			<span>{value.label}</span>
		} @else if (value.kind === 'b') {
			@{ const doubled = value.count * 2; <span>{doubled}</span> }
		} @else {
			<span>other</span>
		}
		@switch (value.kind) {
			@case 'a': { <span>{value.label}</span> }
			@default: { <span>{value.count}</span> }
		}
		@try { <span>{load()}</span> } @pending { <span>pending</span> } @catch (error) { <span>{error.message}</span> }
		@for (const item of items; index i; key item.id) { <span>{i.toFixed()} {item.id}</span> } @empty { <span>empty</span> }
	</section>
}`;

	const result = compileTsrxForTypeService(source, 'Constructs.tsrx', { loose: false });
	const compact = result.code.replace(/\s+/g, ' ');

	expect(result.errors).toEqual([]);
	expect(formatParseDiagnostics(result.code)).toEqual([]);
	expect(compact).toContain(
		"{(() => { if (value.kind === 'a') return <><span>{value.label}</span></>; else if (value.kind === 'b') return <>{(() => {const doubled = value.count * 2; return <><span>{doubled}</span></>;})()}</>; else return <><span>other</span></>; })()}",
	);
	expect(compact).toContain(
		"{(() => { switch (value.kind) { case 'a': return <><span>{value.label}</span></>; default: return <><span>{value.count}</span></>; } return null; })()}",
	);
	expect(compact).toContain(
		'{((__pending: boolean) => { if (__pending) return <><span>pending</span></>; try { return <><span>{load()}</span></>; } catch (__caught) { return ((error: any) => { return <><span>{error.message}</span></>; })(__caught); } })(false as boolean)}',
	);
	expect(compact).toContain(
		'{(() => { const __rows: Array<Markless.Element> = []; let __index = 0; for (const item of items) { __rows.push(((i: number) => { void (item.id); return <><span>{i.toFixed()} {item.id}</span></>; })(__index)); __index += 1; } if (__rows.length === 0) __rows.push(<><span>empty</span></>); return __rows; })()}',
	);
	expect(result.code).not.toContain('@ts-expect-error');
	expect(result.code).not.toContain('@ts-ignore');
	for (const expression of [
		"value.kind === 'a'",
		"value.kind === 'b'",
		'value.label',
		'value.count * 2',
		'error.message',
		'items',
		'item.id',
		'i.toFixed()',
	]) {
		expectExactMapping(result, source, expression);
	}
	const ifSource = source.indexOf('@if');
	const ifMapping = result.mappings.find(
		(mapping) =>
			mapping.sourceOffsets[0] === ifSource &&
			result.code.slice(
				mapping.generatedOffsets[0],
				mapping.generatedOffsets[0] + mapping.generatedLengths[0],
			) === 'if',
	);
	expect(ifMapping?.data).toMatchObject({
		verification: false,
		completion: false,
		semantic: false,
		navigation: false,
		structure: true,
	});
});

test('compileTsrxForTypeService reuses the ruled construct expression outside JSX children', () => {
	const source = `export function ExpressionConstruct({ ready }: { ready: boolean }) @{
	const chosen = @if (ready) { <span>yes</span> } @else { <span>no</span> };
	<div>{chosen}</div>
}`;
	const result = compileTsrxForTypeService(source, 'ExpressionConstruct.tsrx', { loose: false });
	const compact = result.code.replace(/\s+/g, ' ');

	expect(result.errors).toEqual([]);
	expect(formatParseDiagnostics(result.code)).toEqual([]);
	expect(compact).toContain(
		'const chosen = (() => { if (ready) return <><span>yes</span></>; else return <><span>no</span></>; })();',
	);
});

test('compileTsrxForTypeService lowers nested statement containers and expression TSRX values', () => {
	const source = `export function Blocks({ title, value }: { title: string; value: number }) @{
	const fallback = @if (value > 0) {
		<span>{title.toUpperCase()}</span>
	} @else {
		<span>{title.toLowerCase()}</span>
	};
	<section>
		@{
			const label = title.trim();
			<span>{label}</span>
		}
		{fallback}
	</section>
}`;

	const result = compileTsrxForTypeService(source, 'Blocks.tsrx', { loose: true });

	expect(result.errors).toEqual([]);
	expect(formatParseDiagnostics(result.code)).toEqual([]);
	expect(result.code).not.toContain('@{');
	expect(result.code).not.toContain('@if');
	expect(result.code).toContain('return <section>');
	expect(result.code).toContain('const fallback =');
	expect(result.code).toContain('if (value > 0)');
	expect(result.code).toContain('const label = title.trim();');
	expectExactMapping(result, source, 'value > 0');
	expectExactMapping(result, source, 'title.toUpperCase()');
	expectExactMapping(result, source, 'title.toLowerCase()');
	expectExactMapping(result, source, 'label');
	expectExactMapping(result, source, 'fallback');
});

test('compileTsrxForTypeService preserves spread attribute expressions', () => {
	const source = `type Props = { attrs: Record<string, string>; id: string };
export function Spread({ attrs, id }: Props) @{
	<section {...attrs} data-id={id}>{id}</section>
}`;

	const result = compileTsrxForTypeService(source, 'Spread.tsrx', { loose: true });

	expect(result.errors).toEqual([]);
	expect(formatParseDiagnostics(result.code)).toEqual([]);
	expect(result.code).toContain('<section {...attrs} data-id={id}>{id}</section>');
	expectExactMapping(result, source, 'attrs');
	expectExactMapping(result, source, 'id');
});

test('compileTsrxForTypeService preserves fragments as TSX parser output', () => {
	const source = `export function Fragmented({ title, count }: { title: string; count: number }) @{
	<>
		<header>{title}</header>
		<span>{count + 1}</span>
	</>
}`;

	const result = compileTsrxForTypeService(source, 'Fragmented.tsrx', { loose: true });

	expect(result.errors).toEqual([]);
	expect(formatParseDiagnostics(result.code)).toEqual([]);
	expect(result.code).toContain('return <>');
	expect(result.code).toContain('<header>{title}</header>');
	expect(result.code).toContain('<span>{count + 1}</span>');
	expectExactMapping(result, source, 'title');
	expectExactMapping(result, source, 'count + 1');
});

test('compileTsrxForTypeService assigns ruled mapping profiles to TSX tokens and insertion gaps', () => {
	const source = `export function Mapped({ value, attrs }: { value: string; attrs: Record<string, string> }) @{
	<div class="card" title={value} {...attrs}>{value}</div>
}`;
	const result = compileTsrxForTypeService(source, 'Mapped.tsrx', { loose: true });
	const mappingFor = (text: string, from = 0) => {
		const sourceOffset = source.indexOf(text, from);
		return result.mappings.find(
			(mapping) =>
				mapping.sourceOffsets[0] === sourceOffset &&
				mapping.lengths[0] === text.length &&
				result.code.slice(
					mapping.generatedOffsets[0],
					mapping.generatedOffsets[0] + mapping.generatedLengths[0],
				) === text,
		);
	};

	expect(mappingFor('div', source.indexOf('<div'))?.data).toMatchObject({
		verification: true,
		completion: true,
		semantic: true,
		navigation: true,
		structure: true,
		format: false,
	});
	expect(mappingFor('class')?.data).toMatchObject({ verification: true, structure: true });
	expect(mappingFor('value', source.indexOf('title='))?.data).toMatchObject({
		verification: true,
		completion: true,
		semantic: true,
		navigation: true,
		structure: false,
	});
	expect(mappingFor('<', source.indexOf('<div'))?.data).toMatchObject({
		verification: false,
		completion: true,
		semantic: false,
		navigation: false,
		structure: true,
	});
	expect(mappingFor(' ', source.indexOf('<div'))?.data.verification).toBe(false);
	expect(mappingFor('"card"')?.data.structure).toBe(false);
	expect(mappingFor('card')?.data.structure).toBe(false);
});

test('compileTsrxForTypeService maps component tag names, attributes, and opening-tag insertion gaps', () => {
	const source = `import { Nav } from './Nav.tsrx';
export function App({ active }: { active: boolean }) @{
	<Nav label="Home" active={active}>content</Nav>
}`;
	const result = compileTsrxForTypeService(source, 'App.tsrx', { loose: true });
	const opening = source.indexOf('Nav label');
	const closing = source.lastIndexOf('Nav>');
	const gap = source.indexOf(' ', opening);
	const mappingAt = (offset: number, length: number) =>
		result.mappings.find(
			(mapping) => mapping.sourceOffsets[0] === offset && mapping.lengths[0] === length,
		);

	expect(mappingAt(opening, 3)?.data).toMatchObject({
		verification: true,
		completion: true,
		navigation: true,
		structure: true,
	});
	expect(mappingAt(closing, 3)?.data).toMatchObject({ navigation: true, structure: true });
	expect(mappingAt(source.indexOf('label='), 5)?.data).toMatchObject({
		verification: true,
		completion: true,
		navigation: true,
	});
	expect(mappingAt(gap, 1)?.data).toMatchObject({
		verification: false,
		completion: true,
		navigation: false,
		structure: true,
	});
});

test('compileTsrxForTypeService maps TypeScript import insertion boundaries', () => {
	const withoutImports = `export function App() @{ <main /> }`;
	const withoutImportsResult = compileTsrxForTypeService(withoutImports, 'App.tsrx', {
		loose: true,
	});
	const fileStartMapping = withoutImportsResult.mappings.find(
		(mapping) =>
			mapping.sourceOffsets[0] === 0 &&
			mapping.lengths[0] === 1 &&
			mapping.generatedOffsets[0] === 0 &&
			mapping.generatedLengths[0] === 1,
	);

	expect(fileStartMapping?.data).toMatchObject({
		verification: false,
		completion: true,
		navigation: false,
		structure: true,
	});

	const withImports = `import { Row } from './Row.tsrx';
import type { Props } from './types.ts';
export function App(props: Props) @{ <Row {...props} /> }`;
	const withImportsResult = compileTsrxForTypeService(withImports, 'App.tsrx', {
		loose: true,
	});
	for (const terminator of [withImports.indexOf(';') + 1, withImports.indexOf(';', 40) + 1]) {
		const generatedTerminator = withImportsResult.code.indexOf(
			';',
			terminator === withImports.indexOf(';') + 1 ? 0 : withImportsResult.code.indexOf(';') + 1,
		) + 1;
		const boundaryMapping = withImportsResult.mappings.find(
			(mapping) =>
				mapping.sourceOffsets[0] === terminator - 1 &&
				mapping.lengths[0] === 1 &&
				mapping.generatedOffsets[0] === generatedTerminator - 1 &&
				mapping.generatedLengths[0] === 1,
		);
		expect(boundaryMapping?.data).toMatchObject({
			verification: false,
			completion: true,
			navigation: false,
			structure: true,
		});
	}
});

function expectExactMapping(
	result: ReturnType<typeof compileTsrxForTypeService>,
	source: string,
	text: string,
): void {
	const sourceOffset = source.indexOf(text);
	expect(sourceOffset, `source offset for ${text}`).toBeGreaterThanOrEqual(0);
	expect(
		result.mappings.find(
			(mapping) =>
				mapping.sourceOffsets[0] === sourceOffset &&
				mapping.lengths[0] === text.length &&
				mapping.generatedLengths[0] === text.length &&
				result.code.slice(
					mapping.generatedOffsets[0],
					mapping.generatedOffsets[0] + text.length,
				) === text,
		),
		`exact mapping for ${text}`,
	).toBeDefined();
}

function formatParseDiagnostics(source: string): string[] {
	return ts
		.createSourceFile('virtual.tsx', source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX)
		.parseDiagnostics.map((diagnostic) =>
			ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
		);
}

test('compileTsrxForTypeService declares the @catch bindings as function parameters', () => {
	const source = `export function Retry(props: { load: () => Promise<string> }) @{
	<section>
		@try { <span>{props.load()}</span> } @catch (failure, again) { <button onClick={again}>{String(failure)}</button> }
	</section>
}`;

	const result = compileTsrxForTypeService(source, 'Retry.tsrx', { loose: false });

	expect(result.errors).toEqual([]);
	expect(formatParseDiagnostics(result.code)).toEqual([]);
	expect(result.code.replace(/\s+/g, ' ')).toContain('return ((failure: any, again: () => void) => {');
	expect(result.code.replace(/\s+/g, ' ')).toContain('})(__caught, () => {});');
	expectExactMapping(result, source, 'again');
});
