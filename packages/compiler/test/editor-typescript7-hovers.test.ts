import { mkdirSync, promises as fs, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
	createEditorProject,
	cursorAt,
	type LspPosition,
	removeEditorProject,
	TypeScript7LanguageServer,
} from './support/typescript7-language-server.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

// `«name»` marks where an author hovers; the marker is removed before the file is shown.
const files: Record<string, string> = {
	'lib/card.tsrx': `import type { Children } from '@markless/core';

export type CardProps = { readonly title: string; readonly children?: Children };

export function Card(props: CardProps) @{
	<section>
		<h2>{props.title}</h2>
		{props.«propsChildren»children}
	</section>
}

export function Panel({ «paramChildren»children, title }: { readonly title: string; readonly children?: Children }) @{
	<div title={title}>{children}</div>
}

export function Badge({ «inferredProp»tone = 'info' }) @{
	<span class={tone}>{tone}</span>
}
`,
	'lib/player.tsrx': `import { shared, state } from '@markless/core';

export const «sharedDefinition»player = «sharedCall»shared(() => {
	const box = state({ track: 'Harbour Lights', playing: false });
	return {
		...box,
		toggle() {
			box.playing = !box.playing;
		},
	};
});
`,
	'document.tsrx': `import type { Children } from '@markless/core';
import { «htmlImport»Html } from '@markless/router';

export default function Document({ «documentChildren»children }: { readonly children?: Children }) @{
	<«htmlElement»Html lang="en">
		<head>
			<title>{'Probe'}</title>
		</head>
		<body>{children}</body>
	</Html>
}
`,
	'pages/index.tsrx': `import { computed, element, state, storage } from '@markless/core';
import { «linkImport»Link, type PageProps } from '@markless/router';
import { «cardImport»Card, Panel, Badge } from '../lib/card.tsrx';
import { player } from '../lib/player.tsrx';

type Job = { readonly id: number; readonly title: string; readonly done: boolean };

let «storage»theme = «storageCall»storage('theme', 'light');

export default function Home({ «pageParams»params, «pageUrl»url, «pageStatus»status, «pageHttp»http }: PageProps) @{
	let «state»count = «stateCall»state(0);
	const «computedSync»doubled = «computedSyncCall»computed(() => count * 2);
	const «computedAsync»jobs = «computedAsyncCall»computed(async ({ «runSignal»signal }): Promise<Job[]> => (signal.aborted ? [] : []));
	const «elementHandle»field = «elementCall»element<HTMLInputElement>();
	const «sharedRead»track = player.track;

	<main style={{ «styleProp»color: 'red' }} class="home">
		<p>{theme} {doubled} {url.pathname} {status} {String(params)} {http?.request.url}</p>
		<button «clickProp»onClick={(«clickEvent»event) => { count = count + event.detail; }}>{track}</button>
		<input el={«elProp»field} «inputProp»onInput={(«inputEvent»event) => { theme = event.currentTarget.value; }} />
		<canvas «attachProp»attach={(«attachElement»canvas) => { canvas.width = 1; }} />
		@try {
			@for (const «forRow»job of «tryValue»jobs; index «forIndex»i; key job.id) {
				<li>
					@if (job.done) {
						<p>{i}</p>
					}
					<«linkElement»Link «linkHref»href="/" «linkPrefetch»prefetch="intent">{job.«rowMember»title}</Link>
				</li>
			}
		} @pending {
			<p>Loading</p>
		}
		<«cardElement»Card title="Card">
			<Panel title="Panel">
				<Badge tone="warn" />
			</Panel>
		</Card>
	</main>
}
`,
	'pages/jobs/[id].tsrx': `import type { PageProps } from '@markless/router';

export default function «pageComponent»Job({ «patternParams»params }: PageProps<{ id: string }>) @{
	<p>{params.id}</p>
}
`,
	'pages/sweep.tsrx': `import { «computedFn»computed, «elementFn»element, «renderFn»render, «stateFn»state, «storageFn»storage, «sharedFn»shared, type «componentType»Component, type PropsOf } from '@markless/core';
import { Link } from '@markless/router';
import { accordion, «uiNamespace»checkbox, popover, select, tree } from '@markless/ui';

export function Button({ «propsOfChildren»children, ...«propsOfRest»rest }: «propsOfType»PropsOf<'button'>) @{
	<button {...rest}>{children}</button>
}

export const views: readonly «componentList»Component[] = [];

export default function Sweep() @{
	const label = element<HTMLParagraphElement>();
	<«divTag»div «classAttr»class="x" «tabindexAttr»tabindex="0" «ariaAttr»aria-labelledby={label} «styleAttr»style="color: red" «documentKey»onDocumentKeyDown={(«documentKeyEvent»event) => event.key} «visibleProp»onVisible={(«visibleEvent»event) => event.target} «overlayProp»overlay={false} «elAttr»el={label}>
		<p el={label}>Label</p>
		<Link href="/jobs/[id]" «linkParams»params={{ id: '1' }}>Job</Link>
		<checkbox.«uiRoot»root>
			<checkbox.«uiTrigger»trigger />
		</checkbox.root>
		<popover.«uiPopoverRoot»root />
		<select.root>
			<select.«uiSelectContent»content />
		</select.root>
		<accordion.root>
			<accordion.«uiAccordionItem»item />
		</accordion.root>
		<tree.root>
			<tree.item>
				<tree.«uiTreeItemContent»itemcontent>
					<tree.«uiTreeNestedItem»item />
				</tree.itemcontent>
			</tree.item>
		</tree.root>
	</div>
}
`,
	'pages/tags.tsrx': `export default function Tags() @{
	let «domElementVar»node: Element | undefined;
	<«formTag»form>
		<«ulTag»ul «ulClass»class="list">
			<li>{String(node)}</li>
		</ul>
		<«inputTag»input «inputAriaLabel»aria-label="Name" />
		<«brTag»br />
		<«buttonTag»button «buttonOnClick»onClick={() => {}}>Send</button>
		<«aTag»a href="/">Home</a>
	</form>
}
`,
	'pages/narrowing.tsrx': `export default function Narrowing({ value }: { readonly value: string | number }) @{
	@if (typeof value === 'string') {
		<p>{«ifNarrowed»value.length}</p>
	}
}
`,
	'api/items.get.ts': `import type { EndpointHttpContext } from '@markless/router';

export default function items(«apiContext»context: EndpointHttpContext<{ id: string }>) {
	return { id: context.params.id };
}
`,
};

type Probe = { readonly file: string; readonly name: string; readonly position: LspPosition };

function markedFiles(): { texts: Record<string, string>; probes: Probe[] } {
	const texts: Record<string, string> = {};
	const probes: Probe[] = [];
	for (const [file, marked] of Object.entries(files)) {
		const lines = marked.split('\n');
		const out: string[] = [];
		lines.forEach((line, lineIndex) => {
			let text = line;
			for (;;) {
				const open = text.indexOf('«');
				if (open < 0) break;
				const close = text.indexOf('»', open);
				probes.push({
					file,
					name: text.slice(open + 1, close),
					position: { line: lineIndex, character: open },
				});
				text = text.slice(0, open) + text.slice(close + 1);
			}
			out.push(text);
		});
		texts[file] = out.join('\n');
	}
	return { texts, probes };
}

let project = '';
let server: TypeScript7LanguageServer;
const { texts, probes } = markedFiles();
const hovers = new Map<string, string>();
const docs = new Map<string, string>();

beforeAll(async () => {
	project = createEditorProject({
		'@markless/router': join(repoRoot, 'packages/router'),
		'@markless/core': join(repoRoot, 'packages/core'),
		'@markless/typescript-plugin': join(repoRoot, 'packages/typescript-plugin'),
		'@markless/ui': join(repoRoot, 'packages/headless/components'),
	});
	for (const [file, text] of Object.entries(texts)) {
		mkdirSync(dirname(join(project, file)), { recursive: true });
		writeFileSync(join(project, file), text);
	}
	const routeTypes = createRequire(join(project, 'package.json')).resolve(
		'@markless/router/vite/route-types',
	);
	const { routeTypesOutputPath, writeRouteTypes } = await import(pathToFileURL(routeTypes).href);
	await writeRouteTypes(fs, project);
	const tsconfigPath = join(project, 'tsconfig.json');
	const tsconfig = JSON.parse(readFileSync(tsconfigPath, 'utf8'));
	writeFileSync(
		tsconfigPath,
		JSON.stringify({ ...tsconfig, include: ['**/*', routeTypesOutputPath] }),
	);
	const inlayHints = {
		inlayHints: {
			parameterNames: { enabled: 'all', suppressWhenArgumentMatchesName: false },
			parameterTypes: { enabled: true },
			variableTypes: { enabled: true, suppressWhenTypeMatchesName: false },
			propertyDeclarationTypes: { enabled: true },
			functionLikeReturnTypes: { enabled: true },
			enumMemberValues: { enabled: true },
		},
	};
	server = await TypeScript7LanguageServer.start(project, {
		typescript: inlayHints,
		javascript: inlayHints,
		'js/ts': inlayHints,
	});
	for (const [file, text] of Object.entries(texts)) server.show(join(project, file), text);
	for (const probe of probes) {
		const hover = await server.hover(join(project, probe.file), probe.position);
		hovers.set(probe.name, hover.code);
		docs.set(probe.name, hover.docs);
	}
}, 60_000);

afterAll(async () => {
	await server?.close();
	if (project) removeEditorProject(project);
});

// The text each hover must show: the names an author imports or reads in the docs.
const expected: Record<string, string> = {
	propsChildren: '(property) children?: Markless.Child',
	paramChildren: '(parameter) children: Markless.Child',
	documentChildren: '(parameter) children: Markless.Child',
	propsOfChildren: '(parameter) children: Markless.Child',
	inferredProp: '(parameter) tone: string',
	htmlImport: '(alias) const Html: (props: HtmlProps) => unknown',
	htmlElement: '(alias) const Html: (props: HtmlProps) => unknown',
	linkImport: '(alias) const Link: LinkComponent',
	linkElement: '(alias) const Link: LinkComponent',
	cardImport: '(alias) function Card(props: CardProps): Markless.Element',
	cardElement: '(alias) function Card(props: CardProps): Markless.Element',
	uiRoot: 'checkbox.RootProps): Markless.Element',
	uiPopoverRoot: 'popover.RootProps): Markless.Element',
	uiSelectContent: 'select.ContentProps): Markless.Element',
	uiAccordionItem: 'accordion.ItemProps): Markless.Element',
	uiTreeItemContent: 'tree.ItemContentProps): Markless.Element',
	uiTreeNestedItem: 'tree.ItemProps): Markless.Element',
	state: 'let count: number',
	computedSync: 'const doubled: number',
	computedAsync: 'const jobs: Job[]',
	tryValue: 'const jobs: Job[]',
	forRow: 'const job: Job',
	forIndex: '(parameter) i: number',
	rowMember: '(property) title: string',
	ifNarrowed: '(parameter) value: string',
	storage: 'let theme: string',
	elementHandle: 'const field: HTMLInputElement',
	elProp: 'const field: HTMLInputElement',
	sharedDefinition: 'const player: SharedDefinition<{',
	sharedRead: 'const track: string',
	pageComponent: 'function Job({ params }: PageProps<{\n    id: string;\n}>): Markless.Element',
	domElementVar: 'let node: Element | undefined',
	ulTag: '(property) ul: Markless.PropsOf<"ul">',
	inputTag: '(property) input: Markless.PropsOf<"input">',
	brTag: '(property) br: Markless.PropsOf<"br">',
	buttonTag: '(property) button: Markless.PropsOf<"button">',
	aTag: '(property) a: Markless.PropsOf<"a">',
	formTag: '(property) form: Markless.PropsOf<"form">',
	ulClass: '(property) class?: string | undefined',
	inputAriaLabel: '(property) aria-label: string',
	buttonOnClick:
		'(property) onClick?: Markless.EventHandler<PointerEvent, HTMLButtonElement> | undefined',
	pageParams: '(parameter) params: Readonly<Readonly<Record<string, string>>>',
	patternParams: '(parameter) params: Readonly<{',
	pageUrl: '(parameter) url: URL',
	pageStatus: '(parameter) status: number',
	pageHttp: '(parameter) http: HttpContext<AppLocals>',
	apiContext: '(parameter) context: EndpointHttpContext<{',
	clickProp:
		'(property) onClick?: Markless.EventHandler<PointerEvent, HTMLButtonElement> | undefined',
	clickEvent:
		'(parameter) event: Markless.EventWithCurrentTarget<PointerEvent, HTMLButtonElement>',
	inputProp:
		'(property) onInput?: Markless.EventHandler<InputEvent, HTMLInputElement> | undefined',
	inputEvent: '(parameter) event: Markless.EventWithCurrentTarget<InputEvent, HTMLInputElement>',
	documentKey:
		'(property) onDocumentKeyDown?: Markless.GlobalEventHandler<KeyboardEvent, Document> | undefined',
	documentKeyEvent: '(parameter) event: KeyboardEvent & {',
	visibleProp:
		'(property) onVisible?: Markless.EventHandler<Markless.VisibleEvent, HTMLDivElement> | undefined',
	visibleEvent:
		'(parameter) event: Markless.EventWithCurrentTarget<Markless.VisibleEvent, HTMLDivElement>',
	attachProp:
		'(property) attach?: Markless.OneOrMany<Markless.NativeElementBehavior<HTMLCanvasElement>> | undefined',
	attachElement: '(parameter) canvas: HTMLCanvasElement',
	divTag: '(property) div: Markless.PropsOf<"div">',
	classAttr: '(property) class?: string | undefined',
	tabindexAttr: '(property) tabindex?: Markless.NumericAttributeValue | undefined',
	styleAttr: '(property) style?: string | Markless.StyleObject | undefined',
	styleProp: '(property) color?: Property.Color | undefined',
	overlayProp: '(property) overlay?: boolean | undefined',
	elAttr: '(property) el?: Markless.ElementHandleList | HTMLDivElement',
	linkHref: '(property) href?: "/" | undefined',
	linkPrefetch: '(property) LinkNavigationProps.prefetch?:',
	linkParams: '(property) params: {',
	propsOfType: '(alias) type PropsOf<Tag extends IntrinsicTagName>',
	componentType: '(alias) type Component = CsrRenderArtifact',
	stateFn: '(alias) function state<T>(initial: T): T',
	computedFn: '(alias) function computed<T>(',
	elementFn: 'ElementHandle<T>',
	storageFn: '(alias) function storage(',
	sharedFn: 'SharedDefinition<T>',
	renderFn: '(alias) function render(component: CsrRenderable',
};

test.each(Object.entries(expected))(
	'TypeScript 7.1 hovers %s under its public name',
	(name, text) => {
		expect(hovers.get(name)).toContain(text);
	},
);

test('a framework component hover shows its call, not how it renders itself', () => {
	for (const name of ['htmlImport', 'linkImport']) {
		expect(hovers.get(name)).not.toMatch(/renderSsr|renderCsr|renderContext/);
	}
});

test('an element tag hovers as one short named type', () => {
	for (const name of ['ulTag', 'inputTag', 'brTag', 'buttonTag', 'aTag', 'formTag', 'divTag']) {
		expect(hovers.get(name)!.length, name).toBeLessThan(48);
	}
});

test('no TypeScript 7.1 hover in the fixture names the internal type namespace', () => {
	for (const probe of probes) {
		const hover = hovers.get(probe.name);
		expect(hover, probe.name).not.toBe('');
		expect(hover, probe.name).not.toMatch(/__|TypeService|Markless\.Markless/);
	}
});

test('attribute completions resolve to the same public names as their hovers', async () => {
	const file = join(project, 'pages/complete.tsrx');
	const { text, position } = cursorAt(`export default function Complete() @{
	<button §></button>
}
`);
	server.show(file, text);
	const details = {
		onClick: await server.completionDetail(file, position, 'onClick?'),
		class: await server.completionDetail(file, position, 'class?'),
		attach: await server.completionDetail(file, position, 'attach?'),
	};
	expect(details.onClick).toContain('Markless.EventHandler<PointerEvent, HTMLButtonElement>');
	expect(details.class).toContain('class?: string');
	expect(details.attach).toContain(
		'Markless.OneOrMany<Markless.NativeElementBehavior<HTMLButtonElement>>',
	);
	for (const detail of Object.values(details))
		expect(detail).not.toMatch(/__|TypeService|Markless\.Markless/);
});

test('a ui family completes each of its names once, none repeating the family name', async () => {
	const members = async (name: string, line: string) => {
		const file = join(project, `lib/${name}.ts`);
		const { text, position } = cursorAt(`import { select } from '@markless/ui';\n\n${line}\n`);
		server.show(file, text);
		return server.completionLabels(file, position, '.');
	};
	const values = await members('values', 'export const one = select.§;');
	const types = await members('types', 'export type One = select.§;');
	expect(values).toEqual(expect.arrayContaining(['content', 'state', 'itemstate']));
	expect(types).toEqual(expect.arrayContaining(['ContentProps', 'RootProps', 'ItemProps']));
	for (const labels of [values, types]) {
		expect(labels.filter((label) => /select/i.test(label))).toEqual([]);
		expect(new Set(labels).size).toBe(labels.length);
	}
});

test('inlay hints over the fixture name no internal type and print nothing long', async () => {
	const labels: string[] = [];
	for (const [file, text] of Object.entries(texts)) {
		labels.push(...(await server.inlayHintLabels(join(project, file), text)));
	}
	expect(labels).toEqual(
		expect.arrayContaining([
			': EventWithCurrentTarget<PointerEvent,HTMLButtonElement>',
			': Job[]',
		]),
	);
	for (const label of labels) {
		expect(label).not.toMatch(/__|TypeService|Markless\.Markless/);
		expect(label.length, label).toBeLessThan(80);
	}
});

test('a core function hovers as one plain line per overload, with the doc text of the overload shown', () => {
	const exact: Record<string, string> = {
		computedFn:
			'(alias) function computed<T>(fn: (run: {\n    signal: AbortSignal;\n}) => Promise<T>): Awaited<T>\n(alias) function computed<T>(fn: () => T): T',
		computedSyncCall: '(alias) function computed<number>(fn: () => number): number',
		computedAsyncCall:
			'(alias) function computed<Job[]>(fn: (run: {\n    signal: AbortSignal;\n}) => Promise<Job[]>): Job[]',
		stateFn: '(alias) function state<T>(initial: T): T',
		stateCall: '(alias) function state<0>(initial: 0): 0',
		elementFn:
			'(alias) function element<T extends Element | Element[] | undefined = Element>(): ElementHandle<T>',
		elementCall: '(alias) function element<HTMLInputElement>(): HTMLInputElement',
		storageFn:
			'(alias) function storage(fallback: string): string\n(alias) function storage(key: string, fallback: string): string',
		storageCall: '(alias) function storage(key: string, fallback: string): string',
		sharedFn:
			'(alias) function shared<T>(create: () => T, options?: SharedOptions): SharedDefinition<T>',
	};
	for (const [name, text] of Object.entries(exact)) expect(hovers.get(name), name).toBe(text);
	for (const name of [...Object.keys(exact), 'sharedCall']) {
		expect(hovers.get(name), name).not.toMatch(/recipe|derive|AsyncComputed/i);
		expect(docs.get(name), name).not.toMatch(/recipe/i);
		expect(docs.get(name), name).not.toBe('');
	}
	expect(docs.get('computedFn')).toMatch(/^An async value[\s\S]*Without `async`, `computed\(\(\) => \.\.\.\)` is a value worked out/);
	expect(docs.get('computedSyncCall')).toBe(
		'A value worked out from the state it reads, kept up to date as that state changes.',
	);
	expect(docs.get('computedAsyncCall')).toMatch(/^An async value, typed as what the promise resolves to/);
	expect(docs.get('storageFn')).toContain('`storage(fallback)` keys it by the variable\'s name; `storage(key, fallback)` names the key.');
	expect(docs.get('storageCall')).toMatch(/under `key`/);
	expect(hovers.get('runSignal')).toBe('(parameter) signal: AbortSignal');
	expect(docs.get('runSignal')).toMatch(/^Aborts when a newer run starts/);
});
