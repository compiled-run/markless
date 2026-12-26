import { expect, test } from 'vitest';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A namespace member tag (<parts.Card />) over a sibling .tsui module asks WHICH
// component of that module composes here. Answering "the module" instead of "the
// component it named" cost the composed child its identity: the module's root
// rendered in every part's place, and the enclosing module withheld its own
// component surface, so the name a parent used to reach it went unanswered.

const PARTS = `export function Card({ label }) @{
	<div class="card">{label}</div>
}
export function Badge({ text }) @{
	<span class="badge">{text}</span>
}`;

async function compileGallery(gallery: string) {
	const [parts, result] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/parts.tsui', source: PARTS, importSource: './parts.tsui' },
		{ filename: 'src/Gallery.tsui', source: gallery },
	]);
	return { parts: parts!, gallery: result! };
}

// WHICH parts the module names, not how many times: a part is reached from the
// render call and again from the element()-handle marker.
const namedPartsOf = (ssrModuleSource: string) => [
	...new Set(
		[...ssrModuleSource.matchAll(/marklessSsrComponentPart\([^,]+,"([^"]+)"\)/g)].map(
			(match) => match[1],
		),
	),
];

test('a namespace member tag composes the part it names, not the module root', async () => {
	// Badge is not the module's root component, so taking the module surface
	// whole renders Card in its place.
	const { gallery } = await compileGallery(`import * as parts from './parts.tsui';
export function Gallery() @{
	<section><parts.Badge text="New" /></section>
}`);

	expect(gallery.semanticGraph.diagnostics).toEqual([]);
	expect(gallery.semanticGraph.componentEdges).toEqual([
		expect.objectContaining({
			childComponentName: 'Badge',
			importSource: './parts.tsui',
			importKind: 'namespace',
		}),
	]);
	expect(namedPartsOf(gallery.publicRenderModule.ssrModuleSource)).toContain('Badge');
});

test('a namespace member tag names the same part a named import of it names', async () => {
	const member = await compileGallery(`import * as parts from './parts.tsui';
export function Gallery() @{
	<section><parts.Badge text="New" /></section>
}`);
	const named = await compileGallery(`import { Badge } from './parts.tsui';
export function Gallery() @{
	<section><Badge text="New" /></section>
}`);

	expect(namedPartsOf(member.gallery.publicRenderModule.ssrModuleSource)).toEqual(
		namedPartsOf(named.gallery.publicRenderModule.ssrModuleSource),
	);
	expect(namedPartsOf(named.gallery.publicRenderModule.ssrModuleSource)).toEqual(['Badge']);
});

test('a module that composes a member tag still publishes its own component surface', async () => {
	// The enclosing component's export is what a composing page names to reach
	// it. A single-component module used to withhold it entirely.
	const { gallery } = await compileGallery(`import * as parts from './parts.tsui';
export function Gallery() @{
	<section><parts.Card label="Alpha" /></section>
}`);

	expect(gallery.semanticGraph.diagnostics).toEqual([]);
	expect(gallery.publicRenderModule.ssrComponentExports).toEqual([
		{ exportName: 'Gallery', ssrFunctionName: 'marklessRenderSsr' },
	]);
});

test('a multi-component module publishes every component under its export name', async () => {
	const { parts } = await compileGallery(`import * as parts from './parts.tsui';
export function Gallery() @{
	<section><parts.Card label="Alpha" /></section>
}`);

	expect(parts.publicRenderModule.ssrComponentExports).toEqual([
		{ exportName: 'Card', ssrFunctionName: 'marklessRenderSsr' },
		{ exportName: 'Badge', ssrFunctionName: 'marklessRenderSsrBadge' },
	]);
});

test('a member tag naming a part the linked module does not serve is a loud error', async () => {
	// Fail closed: the module answered and has no such component, so this is a
	// fact at compile time, not a link that has yet to happen. Emitting it would
	// compile to a named read the bundler rejects with MISSING_EXPORT.
	const { gallery } = await compileGallery(`import * as parts from './parts.tsui';
export function Gallery() @{
	<section><parts.Nope /></section>
}`);

	const diagnostic = gallery.semanticGraph.diagnostics.find(
		(item) => item.code === 'MARKLESS_COMPONENT_TAG_UNRESOLVED',
	);
	expect(diagnostic?.severity).toBe('error');
	expect(diagnostic?.message).toContain('parts.Nope');
	expect(diagnostic?.message).toContain('./parts.tsui');
	expect(diagnostic?.why).toContain('Card');
	expect(diagnostic?.primarySpan?.filename).toBe('src/Gallery.tsui');
});

test('a member tag that walks two segments into a .tsui surface is a loud error', async () => {
	// A compiled .tsui publishes its parts in one flat map keyed by export name,
	// so nothing under the module surface can hold a second segment. Emitting the
	// tag anyway took its LAST segment and composed whatever answered to that,
	// silently rendering a different part.
	const { gallery } = await compileGallery(`import * as parts from './parts.tsui';
export function Gallery() @{
	<section><parts.forms.field /></section>
}`);

	const diagnostic = gallery.semanticGraph.diagnostics.find(
		(item) => item.code === 'MARKLESS_COMPONENT_TAG_UNRESOLVED',
	);
	expect(diagnostic?.severity).toBe('error');
	expect(diagnostic?.message).toContain('parts.forms.field');
	expect(diagnostic?.message).toContain('./parts.tsui');
	expect(diagnostic?.why).toContain('Card');
	expect(diagnostic?.primarySpan?.filename).toBe('src/Gallery.tsui');
});

test('a named import of a .tsui cannot be walked into either', async () => {
	// `import { forms } from './parts.tsui'` names a component, never an object
	// holding more of them, so `<forms.field />` is the same unrepresentable read.
	const { gallery } = await compileGallery(`import { forms } from './parts.tsui';
export function Gallery() @{
	<section><forms.field /></section>
}`);

	const diagnostic = gallery.semanticGraph.diagnostics.find(
		(item) => item.code === 'MARKLESS_COMPONENT_TAG_UNRESOLVED',
	);
	expect(diagnostic?.severity).toBe('error');
	expect(diagnostic?.message).toContain('forms.field');
});

test('a single-segment member tag over the same module stays a clean compile', async () => {
	const { gallery } = await compileGallery(`import * as parts from './parts.tsui';
export function Gallery() @{
	<section><parts.Badge text="New" /></section>
}`);

	expect(gallery.semanticGraph.diagnostics).toEqual([]);
});

test('an unlinked member tag stays deferred, because the module has not answered yet', async () => {
	// No interface for './unknown.tsui' means the compiler cannot know what it
	// serves. Erroring here would fail a module purely for compile order.
	const [result] = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/Gallery.tsui',
			source: `import * as parts from './unknown.tsui';
export function Gallery() @{
	<section><parts.Card label="Alpha" /></section>
}`,
		},
	]);

	expect(result!.semanticGraph.diagnostics).toEqual([]);
	expect(result!.semanticGraph.componentEdges).toEqual([
		expect.objectContaining({ childComponentName: 'parts.Card', importKind: 'namespace' }),
	]);
});

const GALLERY = `import * as parts from './parts.tsui';
export function Gallery() @{
	<section><parts.Badge text="New" /></section>
}`;

test('a member tag compiled before its module answered still reaches the part, not a named export', async () => {
	// Transform order decides only WHEN the module answers, never WHAT the
	// emitted module reads. A compiled .tsui publishes no ES named exports - its
	// components hang off the default export - so binding the namespace and
	// reading `.Badge` off it resolves to undefined, and the named spelling of
	// the same read is the MISSING_EXPORT the bundler rejects.
	const [unlinked] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/Gallery.tsui', source: GALLERY },
	]);
	const unlinkedSsr = unlinked!.publicRenderModule.ssrModuleSource;

	// Deferred at the graph: the tag is still spelled dotted.
	expect(unlinked!.semanticGraph.componentEdges).toEqual([
		expect.objectContaining({ childComponentName: 'parts.Badge', importKind: 'namespace' }),
	]);

	// Resolved at the emission: the module surface, then the part it names.
	expect(unlinkedSsr).toMatch(/import (\w+) from "\.\/parts\.tsui";/);
	expect(namedPartsOf(unlinkedSsr)).toEqual(['Badge']);
	// No component binding reads a part off a namespace or named import of it.
	expect(unlinkedSsr).not.toMatch(/import \* as \w+ from "\.\/parts\.tsui";\nconst \w+ =/);
	expect(unlinkedSsr).not.toMatch(/import \{ [^}]* as \w+ \} from "\.\/parts\.tsui";/);

	// And the part it composes is the one the linked compile composes.
	const { gallery: linked } = await compileGallery(GALLERY);
	expect(namedPartsOf(unlinkedSsr)).toEqual(
		namedPartsOf(linked.publicRenderModule.ssrModuleSource),
	);
});

test('a plain tag naming an import the linked module does not export is a loud error', async () => {
	const { gallery } = await compileGallery(`import { Nope } from './parts.tsui';
export function Gallery() @{
	<section><Nope /></section>
}`);

	const diagnostic = gallery.semanticGraph.diagnostics.find(
		(item) => item.code === 'MARKLESS_COMPONENT_TAG_UNRESOLVED',
	);
	expect(diagnostic?.message).toBe(
		'Cannot resolve `<Nope />` because `./parts.tsui` does not export a component named `Nope`.',
	);
	expect(diagnostic?.why).toContain('Card');
});

test('a plain tag naming a component its module exports in a list or under another name still compiles', async () => {
	const [, page] = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/words.tsui',
			source: `function Words() @{ <b>words</b> }
function Panda() @{ <Words /> }
export const Bear = Panda;
export { Panda, Words as Listed };`,
			importSource: './words.tsui',
		},
		{
			filename: 'src/Page.tsui',
			source: `import { Bear, Listed, Panda } from './words.tsui';
export default function Page() @{ <main><Bear /><Listed /><Panda /></main> }`,
		},
	]);

	expect(page!.semanticGraph.diagnostics).toEqual([]);
});

test('a component is linked by any name its module exports it under', async () => {
	const [parts, page] = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/parts.tsui',
			source: `export function First() @{ <i>first</i> }
function Card() @{ <b>card</b> }
export { Card as Listed };
export const Row = Card;
export default Card;`,
			importSource: './parts.tsui',
		},
		{
			filename: 'src/Page.tsui',
			source: `import Card, { Listed, Row } from './parts.tsui';
export default function Page() @{ <main><Card /><Listed /><Row /></main> }`,
		},
	]);

	expect(parts!.semanticGraph.moduleGraphInterface.render.components).toMatchObject([
		{ componentName: 'First', exportName: 'First' },
		{ componentName: 'Card', exportName: 'default', otherExportNames: ['Listed', 'Row'] },
	]);
	expect(page!.semanticGraph.componentEdges.map((edge) => [edge.childComponentName, edge.importKind])).toEqual([
		['Card', 'default'],
		['Card', 'default'],
		['Card', 'default'],
	]);
});
