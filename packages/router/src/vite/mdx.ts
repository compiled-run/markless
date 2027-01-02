import { refuseMissingImports } from '@markless/bundler/rolldown';
import { importSpecifierSpans, type SourceSpan } from '@markless/compiler';
import { isMarklessSourceFile, refuseOldEnding } from '@markless/compiler/source-files';
import { toHtml } from 'hast-util-to-html';
import type { Plugin } from 'vite';
import { extname } from 'pathe';
import {
	createMdxHastHandle,
	defineHastPlugin,
	dropHandle,
	HastReader,
	materializeHastTree,
	resolveHastSubscriptions,
	serializeHandle,
	type EstreeProgram,
	type HastNode,
	visitHastHandle,
} from 'satteri';
import { decodePath, parsePath, parseURL, withQuery } from 'ufo';
import { protocolIslandSegment } from '../../../serializer/src/protocol/constants.ts';
import {
	emitQueuedResumeContainerEvent,
	emitAsyncPlanesLoaderInstall,
	emitRosterResumeLoaderInstall,
	emitSharedInstancesLoaderInstall,
	emitSharedPlaneInstall,
	emitStoragePlaneLoaderInstall,
} from '../../../bundler/src/source-module.ts';
import { behaviorsSourceReference } from '../../../bundler/src/behaviors-source.ts';
import { scalarPlanSourceReference } from '../../../bundler/src/scalar-plan-source.ts';
import { STRING_EXPORT_QUERY } from '../../../bundler/src/virtual-ids.ts';
import { servedRenderDataSourceReference } from '../../../bundler/src/served-render-data.ts';
import { PREFETCH_ATTRIBUTE, prefetchAttributeValue } from '../link-attributes.ts';

const MDX_ROUTE_RUNTIME_SPECIFIER = '@markless/router/vite/runtime/mdx-route';

type LiteralInstanceRecorder = (
	source: string,
	instances: ReadonlyArray<{ readonly childSource: string; readonly props: Record<string, unknown> }>,
) => void;

export function mdxTransformPlugin(): Plugin {
	let recordInstances: LiteralInstanceRecorder | undefined;
	let root: string | undefined;
	return {
		name: 'markless-router:mdx',
		enforce: 'pre',
		configResolved(config) {
			root = config.root;
			const markless = config.plugins.find(
				(plugin) =>
					typeof (plugin as { api?: { recordLiteralComponentInstances?: unknown } }).api
						?.recordLiteralComponentInstances === 'function',
			) as { api: { recordLiteralComponentInstances: LiteralInstanceRecorder } } | undefined;
			recordInstances = markless?.api.recordLiteralComponentInstances;
		},
		transform: {
			order: 'pre',
			filter: { id: /\.mdx(?:$|[?#])/ },
			async handler(code, id) {
				if (!isMdxFile(id) || STRING_EXPORT_QUERY.test(id)) {
					return;
				}
				const route = parseMdxRoute(code, id);
				const filename = decodePath(parseURL(id).pathname);
				await refuseMissingImports({
					filename,
					source: code,
					root,
					specifiers: route.specifiers.keys(),
					spans: () => mdxImportSpans(code, filename, route.specifiers),
					resolve: (specifier) => this.resolve(specifier, id, { skipSelf: true }),
					environment: this.environment,
				});
				// An MDX page passes only literals, so the bundler can tell which arms each component it renders shows.
				if (recordInstances) {
					const instances = [];
					for (const component of route.components) {
						const child = await this.resolve(component.specifier, id);
						if (!child || child.external) continue;
						instances.push({
							childSource: child.id.split('?')[0]!,
							props: Object.fromEntries(component.props.map((prop) => [prop.name, prop.value])),
						});
					}
					recordInstances(filename, instances);
				}

				return {
					code: await transformMdxRoute(code, id, route),
					map: null,
				};
			},
		},
	};
}

export async function transformMdxRoute(
	source: string,
	id: string,
	route: MdxRoute = parseMdxRoute(source, id),
) {
	const html = route.parts.map((part) => (part.kind === 'html' ? part.html : '')).join('');
	if (route.components.length === 0) {
		return [
			`import { createMdxRenderDataSurface } from '${MDX_ROUTE_RUNTIME_SPECIFIER}';`,
			`const marklessMdxParts = ${JSON.stringify(route.parts)};`,
			'const marklessMdxRenderData = createMdxRenderDataSurface(marklessMdxParts, []);',
			'const marklessMdxPage = {',
			'  renderData: marklessMdxRenderData,',
			'  storageSeeds: [],',
			'  renderSsr() {',
			`    return { html: ${JSON.stringify(html)} };`,
			'  }',
			'};',
			'export default marklessMdxPage;',
			'',
		].join('\n');
	}

	const query = new URLSearchParams(parsePath(id).search);
	if (query.has('markless-route') || query.has('markless-resume')) {
		return emitMdxClientRoute(route, id, query.has('markless-resume'));
	}
	return emitComposedMdxRoute(route, id);
}

export type MdxRoute = {
	readonly imports: ReadonlyArray<string>;
	readonly importedComponents: ReadonlyMap<string, MdxImportedComponent>;
	/** Each imported file, with the import lines that first name it. */
	readonly specifiers: ReadonlyMap<string, string>;
	readonly components: ReadonlyArray<MdxComponent>;
	/** The page's content in order: runs of plain nodes, and the components between them. */
	readonly blocks: ReadonlyArray<MdxBlock>;
	readonly parts: ReadonlyArray<MdxPart>;
};

export type MdxBlock =
	| { readonly kind: 'static'; readonly nodes: readonly StaticHastNode[] }
	| { readonly kind: 'component'; readonly componentIndex: number };

export type MdxComponent = {
	readonly localName: string;
	readonly specifier: string;
	readonly prefix: string;
	readonly props: ReadonlyArray<MdxProp>;
	readonly childNodes: readonly StaticHastNode[];
	readonly childrenElementTags: ReadonlyArray<string>;
};

type MdxProp = {
	readonly name: string;
	readonly value: unknown;
	readonly valueExpression: string;
};

type MdxImportedComponent = {
	readonly localName: string;
	readonly specifier: string;
};

type MdxPart =
	| {
			readonly kind: 'html';
			readonly html: string;
			readonly elementCount: number;
			readonly commentCount?: number;
			readonly elementTags: ReadonlyArray<string>;
	  }
	| {
			readonly kind: 'component';
			readonly componentIndex: number;
	  };

function emitMdxClientRoute(route: MdxRoute, id: string, resume: boolean): string {
	return [
		`import { createMdxRenderDataSurface, loadMdxSymbol, mdxSymbolLoader${resume ? ', loadMdxRepeatModules, tryResumeMdxScalar' : ''} } from '${MDX_ROUTE_RUNTIME_SPECIFIER}';`,
		...renderBehaviorsLoaderImports(route.components),
		`const marklessMdxSymbolLoaders = ${renderSymbolLoaders(route.components)};`,
		`const marklessMdxRenderData = ${renderMdxRenderDataLoader(route.components, id, route.parts, resume)};`,
		renderOverlayLoader(),
		emitRosterResumeLoaderInstall(),
		emitSharedInstancesLoaderInstall(),
		emitSharedPlaneInstall(),
		// An MDX page composes its islands' storage cells at run time, so every resumed MDX page can serve one.
		...(resume ? [emitAsyncPlanesLoaderInstall(), emitStoragePlaneLoaderInstall()] : []),
		'const marklessMdxPage = {',
		'  renderData: marklessMdxRenderData,',
		'  loadSymbol: marklessMdxLoadSymbol,',
		'};',
		'export default marklessMdxPage;',
		...(resume ? renderMdxResumeHandler() : []),
		'function marklessMdxLoadSymbol(symbolId, children = []) {',
		'  return loadMdxSymbol(symbolId, children, marklessMdxSymbolLoaders);',
		'}',
		'',
	].join('\n');
}

function renderOverlayLoader(): string {
	return "globalThis.__marklessOverlay ??= (root) => root.querySelector('[overlay]') ? import('@markless/web/fns/overlay').then((m) => m.installOverlayBehavior(root)) : undefined;";
}

function emitComposedMdxRoute(route: MdxRoute, id: string): string {
	return [
		`import { composeMdxState, composeMdxView, createMdxRenderDataSurface, loadMdxRepeatModules, loadMdxSymbol, mdxKeptState, mdxSymbolLoader, renderMdxChild, tryResumeMdxScalar } from '${MDX_ROUTE_RUNTIME_SPECIFIER}';`,
		...route.imports,
		'',
		`const marklessMdxParts = ${JSON.stringify(route.parts)};`,
		`const marklessMdxSymbolLoaders = ${renderSymbolLoaders(route.components)};`,
		`const marklessMdxRenderData = ${renderMdxRenderDataLoader(route.components, id)};`,
		`const marklessMdxStorageSeeds = ${renderStorageSeeds(route.components)};`,
		`const marklessMdxHeadInjections = ${renderHeadInjections(route.components)};`,
		'',
		renderOverlayLoader(),
		emitRosterResumeLoaderInstall(),
		emitSharedInstancesLoaderInstall(),
		emitSharedPlaneInstall(),
		emitAsyncPlanesLoaderInstall(),
		emitStoragePlaneLoaderInstall(),
		'',
		'const marklessMdxPage = {',
		'  renderData: marklessMdxRenderData,',
		'  storageSeeds: marklessMdxStorageSeeds,',
		'  headInjections: marklessMdxHeadInjections,',
		'  loadSymbol: marklessMdxLoadSymbol,',
		'  async renderSsr(props = {}, marklessMdxRenderContext) {',
		'    const marklessMdxChildren = [];',
		`    const html = ${renderHtmlExpression(route)};`,
		'    const state = composeMdxState(marklessMdxChildren);',
		'    const view = composeMdxView(marklessMdxParts, marklessMdxChildren, 0);',
		'    const keptState = mdxKeptState(marklessMdxChildren);',
		'    return { html, ...(state ? { state } : {}), ...(view ? { view } : {}), ...(keptState ? { keptState } : {}) };',
		'  },',
		...renderMdxPreload(route.components),
		'};',
		'export default marklessMdxPage;',
		'',
		...renderMdxResumeHandler(),
		'',
		'function marklessMdxLoadSymbol(symbolId, children = []) {',
		'  return loadMdxSymbol(symbolId, children, marklessMdxSymbolLoaders);',
		'}',
		'',
	].join('\n');
}

function renderMdxResumeHandler(): string[] {
	return [
		'let marklessResumeModule;',
		emitQueuedResumeContainerEvent(
			[
				'export async function resumeContainerEvent(input) {',
				'  if (await tryResumeMdxScalar(input, marklessMdxLoadScalarPlan, marklessMdxLoadSymbol)) return;',
				// The execution log forwards an event no record names only to record it.
				'  if (input.logOnly && !input.root.__asyncResumeRuntimeStarted) return;',
				'  input.root.__asyncResumeRuntimeStarted = true;',
				"  const { resumeFromPayloadDocument } = await (marklessResumeModule ??= import('@markless/core/web/resume').catch(error => { marklessResumeModule = undefined; throw error; }));",
				'  const { runtime } = await resumeFromPayloadDocument({',
				'    document: input.root,',
				'    root: input.root,',
				'    loadSymbol: marklessMdxLoadSymbol,',
				'    handoffDispatchOptions: marklessMdxDispatchOptions,',
				'    loadRepeatModules: repeats => loadMdxRepeatModules(repeats, marklessMdxSymbolLoaders),',
				'    renderData: marklessMdxRenderData,',
				'  });',
				'  await runtime.dispatch(input.event, marklessMdxDispatchOptions(input));',
				'}',
				'function marklessMdxDispatchOptions(input) {',
				'  return { syncPolicyAlreadyApplied: input.syncPolicyAlreadyApplied === true, propagationStopped: input.propagationStopped === true, ignoreUnmatched: input.eventRecord == null };',
				'}',
			].join('\n'),
		),
		'function marklessMdxLoadScalarPlan(symbolId) {',
		'  return marklessMdxSymbolLoaders.find(loader => symbolId.startsWith(loader.prefix))?.loadScalarActionPlan(symbolId);',
		'}',
	];
}

function renderMdxPreload(components: ReadonlyArray<MdxComponent>): string[] {
	const localNames = [...new Set(components.map((component) => component.localName))];
	return [
		'  preload() {',
		`    return Promise.all([${localNames
			.map((localName) => `${localName}.preload?.()`)
			.join(', ')}].filter(Boolean));`,
		'  },',
	];
}

function isMdxFile(id: string) {
	return extname(decodePath(parseURL(id).pathname)) === '.mdx';
}

export function parseMdxRoute(source: string, id: string): MdxRoute {
	const imports: string[] = [];
	const specifiers = new Map<string, string>();
	const importedComponents = new Map<string, MdxImportedComponent>();

	const handle = mdxHandle(source, id);
	let root: HastNode;
	try {
		root = materializeHastTree(new HastReader(serializeHandle(handle)));
		const importNodes = ('children' in root ? root.children : []).filter(isMdxEsm);
		const importCollector = defineHastPlugin({
			name: 'markless-router-mdx-imports',
			mdxjsEsm(node) {
				const start = importNodes.shift()?.position?.start;
				const placeOf = (byte: number) =>
					placeAt(id, start && positionAfter(textBefore(node.value, byte), start));
				const program = node.parseExpression();
				if (!program) {
					throw new Error(
						`Markless Router MDX could not parse the import at ${placeOf(0)}. Write it as \`import Name from './name.tsui';\`, on a line of its own.`,
					);
				}
				for (const imported of tsrxImportsFromProgram(program, placeOf)) {
					if (!specifiers.has(imported.specifier))
						specifiers.set(imported.specifier, node.value);
					if (!importedComponents.has(imported.localName)) {
						importedComponents.set(imported.localName, imported);
						imports.push(
							`import ${imported.localName} from ${JSON.stringify(imported.specifier)};`,
						);
					}
				}
			},
		});
		visitHastHandle(
			handle,
			importCollector,
			resolveHastSubscriptions(importCollector),
			source,
			undefined,
		);
	} finally {
		dropHandle(handle);
	}

	return mdxRoute('children' in root ? root.children : [], {
		id,
		imports,
		importedComponents,
		specifiers,
	});
}

export function mdxRoute(
	nodes: readonly HastNode[],
	{
		id,
		...imported
	}: Pick<MdxRoute, 'imports' | 'importedComponents' | 'specifiers'> & { readonly id: string },
): MdxRoute {
	const components: MdxComponent[] = [];
	const blocks = routeBlocksFromHast(nodes, {
		components,
		id,
		importedComponents: imported.importedComponents,
	});
	return { ...imported, components, blocks, parts: blocks.flatMap(routePart) };
}

export function mdxImportSpans(
	source: string,
	filename: string,
	specifiers: MdxRoute['specifiers'],
): ReadonlyMap<string, SourceSpan> {
	return new Map(
		[...specifiers].flatMap(([specifier, lines]) => {
			const span = importSpecifierSpans(lines, 'imports.ts').get(specifier);
			const from = source.indexOf(lines);
			return span && from !== -1
				? [[specifier, { filename, start: from + span.start, end: from + span.end }] as const]
				: [];
		}),
	);
}

type Position = { readonly line: number; readonly column: number };

/** `file:line:column`, or the file alone for a node without a position. */
function placeAt(id: string, position: Position | undefined): string {
	const file = id.replace(/[?#].*$/s, '');
	return position ? `${file}:${position.line}:${position.column}` : file;
}

/** Where the character after `before` is, when `before` starts at `start`. */
function positionAfter(before: string, start: Position = { line: 1, column: 1 }): Position {
	const lines = before.split('\n');
	const column = lines.at(-1)!.length;
	return {
		line: start.line + lines.length - 1,
		column: lines.length === 1 ? start.column + column : column + 1,
	};
}

// The parser counts bytes of the UTF-8 text.
function textBefore(text: string, byte: number): string {
	return new TextDecoder().decode(new TextEncoder().encode(text).subarray(0, byte));
}

// The parser says where it stopped, but never in which file.
function mdxHandle(source: string, id: string) {
	try {
		return createMdxHastHandle(source);
	} catch (error) {
		const stop = /^(\d+):(\d+): (.*?)(?: \(\d+:\d+\))? \([\w:-]+\)$/s.exec(
			(error as Error).message,
		);
		if (!stop) throw error;
		const place = placeAt(id, { line: Number(stop[1]), column: Number(stop[2]) });
		throw new Error(`Markless Router MDX could not read ${place}: ${stop[3]}`, {
			cause: error,
		});
	}
}

function tsrxImportsFromProgram(
	program: EstreeProgram,
	placeOf: (byte: number) => string,
): MdxImportedComponent[] {
	const imports: MdxImportedComponent[] = [];
	for (const statement of program.body) {
		const place = placeOf('start' in statement ? Number(statement.start) : 0);
		if (statement.type !== 'ImportDeclaration') {
			throw new Error(
				`Markless Router MDX: move this code into a .tsui component and import that. An .mdx page holds text and imports of .tsui components, and no other JavaScript. (${place})`,
			);
		}

		const specifier = statement.source.value;
		const defaultImport = statement.specifiers.find(
			(importSpecifier): importSpecifier is EstreeImportDefaultSpecifier =>
				importSpecifier.type === 'ImportDefaultSpecifier',
		);

		if (typeof specifier === 'string') refuseOldEnding(specifier);
		if (typeof specifier !== 'string' || !isMarklessSourceFile(specifier)) {
			const advice =
				typeof specifier === 'string' && /^\.{0,2}\//.test(specifier) && !extname(specifier)
					? `An import of a .tsui file needs the ending: write ${JSON.stringify(`${specifier}.tsui`)}.`
					: "An .mdx page can import nothing else: put state, handlers and other code in a component, for example `import Counter from '../components/Counter.tsui';`.";
			throw new Error(
				`Markless Router MDX: import a .tsui component instead of \`${String(specifier)}\`. ${advice} (${place})`,
			);
		}
		if (!defaultImport || statement.specifiers.length !== 1) {
			throw new Error(tsrxImportShapeMessage(statement.specifiers, specifier, place));
		}

		imports.push({ localName: defaultImport.local.name, specifier });
	}

	return imports;
}

// Render data, symbols and storage seeds are emitted per .tsui file for its default component.
function tsrxImportShapeMessage(
	specifiers: EstreeImportDeclaration['specifiers'],
	specifier: string,
	place: string,
): string {
	const intro = `Markless Router MDX imports a .tsui component as that file's default export, one component per import: ${place}.`;
	const source = JSON.stringify(specifier).slice(1, -1);
	const defaultImport = specifiers.find((entry) => entry.type === 'ImportDefaultSpecifier');
	if (defaultImport) {
		return `${intro} Write \`import ${defaultImport.local.name} from '${source}';\` alone.`;
	}
	const named = specifiers.find(
		(entry): entry is EstreeImportSpecifier => entry.type === 'ImportSpecifier',
	);
	if (named) {
		const exported =
			named.imported.type === 'Identifier'
				? named.imported.name
				: String(named.imported.value);
		return `${intro} Write \`import ${named.local.name} from '${source}';\` and make ${exported} the file's \`export default\`.`;
	}
	return `${intro} Write \`import Component from '${source}';\` and make the component the file's \`export default\`.`;
}

type EstreeImportDeclaration = Extract<
	EstreeProgram['body'][number],
	{ type: 'ImportDeclaration' }
>;

type EstreeImportSpecifier = Extract<
	EstreeImportDeclaration['specifiers'][number],
	{ type: 'ImportSpecifier' }
>;

type EstreeImportDefaultSpecifier = Extract<
	EstreeProgram['body'][number],
	{ type: 'ImportDeclaration' }
>['specifiers'][number] & {
	readonly type: 'ImportDefaultSpecifier';
	readonly local: {
		readonly name: string;
	};
};

function routeBlocksFromHast(nodes: readonly HastNode[], context: RoutePartsContext): MdxBlock[] {
	const blocks: MdxBlock[] = [];
	let staticNodes: HastNode[] = [];
	const endStatic = () => {
		if (staticNodes.length > 0)
			blocks.push({ kind: 'static', nodes: normalizeStaticHastNodes(staticNodes, context) });
		staticNodes = [];
	};

	for (const node of nodes) {
		if (isMdxEsm(node)) {
			continue;
		}

		if (isMdxJsxFlowElement(node) && !isIntrinsicElement(node, context)) {
			endStatic();
			blocks.push(componentBlock(node, context));
			continue;
		}

		staticNodes.push(node);
	}

	endStatic();
	return blocks;
}

function componentBlock(node: MdxJsxElementNode, context: RoutePartsContext): MdxBlock {
	const name = node.name;
	const imported = name ? context.importedComponents.get(name) : undefined;
	if (!imported) {
		throw notImportedError(node, context.id);
	}

	const componentIndex = context.components.length;
	const props = componentProps(node, context.id);
	const prefetch = loweredPrefetch(props);
	// Beside the prop itself: a component may read `prefetch` by name, or only spread its props onto an <a>.
	if (prefetch !== undefined)
		props.push({
			name: PREFETCH_ATTRIBUTE,
			value: prefetch,
			valueExpression: JSON.stringify(prefetch),
		});
	const childNodes = normalizeStaticHastNodes(node.children, context);
	const children = childNodes.length
		? toHtml({ type: 'root', children: childNodes }, { allowDangerousHtml: true })
		: '';
	context.components.push({
		...imported,
		prefix: protocolIslandSegment(componentIndex),
		childNodes,
		childrenElementTags: children ? hastElementTags(childNodes) : [],
		props: children
			? [
					...props,
					{
						name: 'children',
						value: children,
						valueExpression: JSON.stringify(children),
					},
				]
			: props,
	});
	return { kind: 'component', componentIndex };
}

function routePart(block: MdxBlock): MdxPart[] {
	if (block.kind === 'component') return [block];
	const { nodes } = block;
	const html = toHtml({ type: 'root', children: [...nodes] }, { allowDangerousHtml: true });
	if (!html) return [];
	const elementTags = hastElementTags(nodes);
	// Markdown comments join the page's comment walk, which is what every
	// island's branch and boundary anchors index into.
	const commentCount = hastCommentCount(nodes);
	return [
		{
			kind: 'html',
			html,
			elementCount: elementTags.length,
			...(commentCount > 0 ? { commentCount } : {}),
			elementTags,
		},
	];
}

// Static output is root content: a hast root only ever holds non-root nodes.
export type StaticHastNode = Exclude<HastNode, { type: 'root' }>;

function normalizeStaticHastNodes(
	nodes: readonly HastNode[],
	context: RoutePartsContext,
): StaticHastNode[] {
	return nodes.flatMap((node) => normalizeStaticHastNode(node, context));
}

function normalizeStaticHastNode(node: HastNode, context: RoutePartsContext): StaticHastNode[] {
	const { id } = context;
	if (isMdxEsm(node)) {
		return [];
	}
	if (isMdxJsxFlowElement(node) || isMdxJsxTextElement(node)) {
		if (!isIntrinsicElement(node, context)) {
			if (!node.name || !context.importedComponents.has(node.name))
				throw notImportedError(node, id);
			throw new Error(
				`Markless Router MDX: put \`<${node.name}>\` on a line of its own, outside every other element and component. An .mdx page can show a component only there. (${placeAt(id, node.position?.start)})`,
			);
		}
		return [intrinsicElement(node, context)];
	}
	if (isMdxExpression(node)) {
		if (isEmptyMdxExpression(node.value)) return [];
		const value = literalSafeExpressionValue(node.value, () =>
			literalExpressionError(`{${node.value}}`, placeAt(id, node.position?.start)),
		);
		return [{ type: 'text', value: value == null ? '' : String(value) }];
	}
	if (node.type === 'root') {
		return normalizeStaticHastNodes(node.children, context);
	}
	if ('children' in node && Array.isArray(node.children)) {
		return [
			{
				...node,
				children: normalizeStaticHastNodes(node.children as HastNode[], context),
			} as StaticHastNode,
		];
	}
	return [node];
}

// JSX reads a lowercase tag as an HTML element, never as a component binding.
function isIntrinsicElement(node: MdxJsxElementNode, context: RoutePartsContext): boolean {
	const name = node.name;
	return (
		typeof name === 'string' &&
		/^[a-z][a-z0-9-]*$/.test(name) &&
		!context.importedComponents.has(name)
	);
}

const JSX_ATTRIBUTE_NAMES: Readonly<Record<string, string>> = {
	className: 'class',
	htmlFor: 'for',
};

function intrinsicElement(node: MdxJsxElementNode, context: RoutePartsContext): StaticHastNode {
	const properties: Record<string, string | true> = {};
	const isLink = node.name === 'a';
	const props = componentProps(node, context.id);
	const prefetch = isLink ? loweredPrefetch(props) : undefined;
	if (prefetch !== undefined) properties[PREFETCH_ATTRIBUTE] = prefetch;
	for (const { name, value } of props) {
		if (isLink && name === 'prefetch') continue;
		if (value === false || value == null) continue;
		if (typeof value !== 'string' && typeof value !== 'number' && value !== true) {
			if (isLink && name === 'params')
				throw new Error(
					`Markless Router MDX: write the finished address in \`href\` on \`<a>\`, like \`/tags/green\`, and leave out \`params\`. An .mdx page does not fill in a page's address. (${placeAt(context.id, node.position?.start)})`,
				);
			throw new Error(
				`Markless Router MDX: give \`${name}\` on \`<${node.name}>\` text, a number, \`true\` or \`false\`. An HTML attribute cannot hold a list or an object; for \`style\`, write the CSS as text. (${placeAt(context.id, node.position?.start)})`,
			);
		}
		properties[JSX_ATTRIBUTE_NAMES[name] ?? name.toLowerCase()] =
			value === true ? true : String(value);
	}
	return {
		type: 'element',
		tagName: node.name!,
		properties,
		children: normalizeStaticHastNodes(node.children, context),
	} as StaticHastNode;
}

function loweredPrefetch(props: ReadonlyArray<MdxProp>): string | undefined {
	return prefetchAttributeValue(props.find(({ name }) => name === 'prefetch')?.value);
}

function componentProps(node: MdxJsxElementNode, id: string): MdxProp[] {
	return node.attributes.map((attribute) => componentProp(attribute, node, id));
}

function componentProp(
	attribute: MdxJsxAttributeNode,
	node: MdxJsxElementNode,
	id: string,
): MdxProp {
	if (attribute.type === 'mdxJsxExpressionAttribute') {
		throw new Error(
			`Markless Router MDX: write each attribute of \`<${node.name}>\` out instead of \`{${attribute.value}}\`. An .mdx page does not run JavaScript, so it cannot know what is in there. (${placeAt(id, node.position?.start)})`,
		);
	}
	const value = attribute.value;
	if (value == null) {
		return { name: attribute.name, value: true, valueExpression: 'true' };
	}
	if (typeof value === 'string') {
		return { name: attribute.name, value, valueExpression: JSON.stringify(value) };
	}
	const refuse = () =>
		literalExpressionError(
			`${attribute.name}={${value.value}}`,
			placeAt(id, node.position?.start),
		);
	const literal = literalSafeExpressionValue(value.value, refuse);
	return {
		name: attribute.name,
		value: literal,
		valueExpression: literalValueExpression(literal, refuse),
	};
}

function literalSafeExpressionValue(source: string, refuse: () => Error): unknown {
	const program = parseMdxExpressionValue(source);
	const statement = program?.body[0];
	if (program?.body.length !== 1 || statement?.type !== 'ExpressionStatement') throw refuse();
	return evaluateLiteralExpression(statement.expression, refuse);
}

// `{/* note */}` is how MDX writes a comment; it has no value to render.
function isEmptyMdxExpression(source: string): boolean {
	return source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').trim() === '';
}

function parseMdxExpressionValue(source: string): EstreeProgram | null {
	const handle = createMdxHastHandle(`{${source}}`);
	let program: EstreeProgram | null = null;
	try {
		const expressionParser = defineHastPlugin({
			name: 'markless-router-mdx-expression',
			mdxFlowExpression(node) {
				program = node.parseExpression();
			},
			mdxTextExpression(node) {
				program = node.parseExpression();
			},
		});
		visitHastHandle(
			handle,
			expressionParser,
			resolveHastSubscriptions(expressionParser),
			`{${source}}`,
			undefined,
		);
		return program;
	} finally {
		dropHandle(handle);
	}
}

function literalPropertyName(key: EstreeNode): string | undefined {
	if (key.type === 'Identifier' && typeof key.name === 'string') return key.name;
	if (key.type === 'Literal' && typeof key.value === 'string') return key.value;
	return undefined;
}

function isEstreeNode(value: unknown): value is EstreeNode {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as EstreeNode).type === 'string'
	);
}

function evaluateLiteralExpression(node: unknown, refuse: () => Error): unknown {
	if (!isEstreeNode(node)) {
		throw refuse();
	}
	if (node.type === 'Literal') {
		const value = node.value;
		if (
			typeof value === 'string' ||
			typeof value === 'number' ||
			typeof value === 'boolean' ||
			value === null
		) {
			return value;
		}
		throw refuse();
	}
	if (node.type === 'UnaryExpression') {
		const value = evaluateLiteralExpression(node.argument as EstreeNode, refuse);
		if (node.operator === '-' && typeof value === 'number') return -value;
		if (node.operator === '+' && typeof value === 'number') return value;
		if (node.operator === '!') return !value;
		throw refuse();
	}
	if (node.type === 'ArrayExpression') {
		return (node.elements as ReadonlyArray<EstreeNode | null>).map((element) =>
			evaluateLiteralExpression(element ?? undefined, refuse),
		);
	}
	if (node.type === 'ObjectExpression') {
		const value: Record<string, unknown> = {};
		for (const property of node.properties as ReadonlyArray<EstreeNode>) {
			if (
				property.type !== 'Property' ||
				property.kind !== 'init' ||
				property.method ||
				property.computed
			) {
				throw refuse();
			}
			const key = property.key;
			const name = isEstreeNode(key) ? literalPropertyName(key) : undefined;
			if (!name) throw refuse();
			value[name] = evaluateLiteralExpression(property.value, refuse);
		}
		return value;
	}
	if (node.type === 'TemplateLiteral' && (node.expressions as readonly unknown[]).length === 0) {
		return (
			node.quasis as ReadonlyArray<{ readonly value?: { readonly cooked?: string | null } }>
		)
			.map((quasi) => quasi.value?.cooked ?? '')
			.join('');
	}
	throw refuse();
}

function literalValueExpression(value: unknown, refuse: () => Error): string {
	if (typeof value === 'number' && !Number.isFinite(value)) {
		throw refuse();
	}
	const json = JSON.stringify(value);
	if (json === undefined) {
		throw refuse();
	}
	return json;
}

function literalExpressionError(written: string, place: string) {
	const shown = written.length > 60 || written.includes('\n') ? 'this expression' : `\`${written}\``;
	return new Error(
		`Markless Router MDX: write a plain value instead of ${shown}: text in quotes, a number, \`true\`, \`false\`, \`null\`, or a list or object of those. An .mdx page does not run JavaScript; a value that has to be worked out belongs in a .tsui component the page imports. (${place})`,
	);
}

function notImportedError({ name, position }: MdxJsxElementNode, id: string) {
	const place = placeAt(id, position?.start);
	if (!name) {
		return new Error(
			`Markless Router MDX: remove \`<>\` and \`</>\` and keep what is between them. An .mdx page needs no wrapper. (${place})`,
		);
	}
	return new Error(
		/^[A-Z][\w$]*$/.test(name)
			? `Markless Router MDX: import \`${name}\` at the top of the page, for example \`import ${name} from '../components/${name}.tsui';\`. The page uses it without an import. (${place})`
			: `Markless Router MDX: put \`<${name}>\` in a .tsui component and import that. An .mdx page can show plain HTML tags and components it imports by name. (${place})`,
	);
}

function renderHtmlExpression(route: MdxRoute): string {
	return joinExpressions(
		route.parts.map((part) => {
			if (part.kind === 'html') return JSON.stringify(part.html);
			const component = route.components[part.componentIndex]!;
			return `(await renderMdxChild(marklessMdxChildren, ${component.localName}, ${componentPropsExpression(component)}, { componentIndex: ${part.componentIndex}, hostPrefix: ${JSON.stringify(component.prefix)}, symbolPrefix: ${JSON.stringify(component.prefix)}${childrenElementTagsField(component)} }, marklessMdxRenderContext))`;
		}),
	);
}

function childrenElementTagsField(component: MdxComponent): string {
	return component.childrenElementTags.length > 0
		? `, childrenElementTags: ${JSON.stringify(component.childrenElementTags)}`
		: '';
}

function componentPropsExpression(component: MdxComponent): string {
	if (component.props.length === 0) {
		return '{}';
	}
	return `{ ${component.props
		.map((prop) => `${JSON.stringify(prop.name)}: ${prop.valueExpression}`)
		.join(', ')} }`;
}

function joinExpressions(expressions: ReadonlyArray<string>): string {
	const filtered = expressions.filter((expression) => expression !== '""');
	return filtered.length === 0 ? '""' : filtered.join(' + ');
}

function hastElementTags(nodes: readonly HastNode[]): string[] {
	const tags: string[] = [];
	for (const node of nodes) {
		if (node.type === 'element') {
			tags.push(String((node as { readonly tagName?: unknown }).tagName));
		}
		if ('children' in node && Array.isArray(node.children)) {
			tags.push(...hastElementTags(node.children as HastNode[]));
		}
	}
	return tags;
}

function hastCommentCount(nodes: readonly HastNode[]): number {
	let comments = 0;
	for (const node of nodes) {
		if (node.type === 'comment') comments++;
		if ('children' in node && Array.isArray(node.children))
			comments += hastCommentCount(node.children as HastNode[]);
	}
	return comments;
}

// A compiled .tsui child carries its own storage seeds; the MDX page is the
// artifact the host reads them off, so it has to gather its children's.
function renderStorageSeeds(components: ReadonlyArray<MdxComponent>): string {
	const localNames = [...new Set(components.map((component) => component.localName))];
	return localNames.length === 0
		? '[]'
		: `[${localNames.map((localName) => `...(${localName}.storageSeeds ?? [])`).join(', ')}]`;
}

// An island's artifact carries the head tags its dev render needs; the page lists each once.
function renderHeadInjections(components: ReadonlyArray<MdxComponent>): string {
	const localNames = [...new Set(components.map((component) => component.localName))];
	return localNames.length === 0
		? '[]'
		: `[...new Map([${localNames.map((localName) => `...(${localName}.headInjections ?? [])`).join(', ')}].map((injection) => [JSON.stringify(injection), injection])).values()]`;
}

// Each island installs the behavior runtime's loader if it has attach or onVisible; an island without either adds nothing.
function renderBehaviorsLoaderImports(components: ReadonlyArray<MdxComponent>): string[] {
	const specifiers = [...new Set(components.map((component) => component.specifier))];
	return specifiers.map((specifier) => `import ${JSON.stringify(behaviorsSourceReference(specifier))};`);
}

function renderSymbolLoaders(components: ReadonlyArray<MdxComponent>): string {
	return `[${components
		.map(
			(component) =>
				`mdxSymbolLoader(${JSON.stringify(component.prefix)}, () => import(${JSON.stringify(scalarPlanSourceReference(component.specifier))}))`,
		)
		.join(', ')}]`;
}

// A resumed page renders in the browser only what its graph can change, so it loads the served render data.
function renderMdxRenderDataLoader(
	components: ReadonlyArray<MdxComponent>,
	id: string,
	parts?: ReadonlyArray<MdxPart>,
	served = false,
): string {
	const reachedFrom = mdxMaterializedReachRoot(id);
	const imports = components.map((component) => {
		const source = withQuery(component.specifier, {
			'markless-render-data': null,
			...(reachedFrom ? { 'markless-reached-from': reachedFrom } : {}),
		});
		return `import(${JSON.stringify(served ? servedRenderDataSourceReference(source) : source)})`;
	});
	const children = components.map(
		(component, index) =>
			`{ componentIndex: ${index}, hostPrefix: ${JSON.stringify(component.prefix)}, symbolPrefix: ${JSON.stringify(component.prefix)}, props: ${componentPropsExpression(component)}, surface: modules[${index}].marklessPrerenderData }`,
	);
	const load = `Promise.all([${imports.join(', ')}]).then(modules => createMdxRenderDataSurface(marklessMdxParts, [${children.join(', ')}]))`;
	return parts
		? `() => {\nconst marklessMdxParts = ${JSON.stringify(parts)};\nreturn ${load};\n}`
		: `() => ${load}`;
}

function mdxMaterializedReachRoot(id: string): string | undefined {
	const query = new URLSearchParams(parsePath(id).search);
	const reachedFrom = query.get('markless-reached-from');
	if (reachedFrom) return reachedFrom;
	return query.has('markless-route') ? decodePath(parseURL(id).pathname) : undefined;
}

function isMdxEsm(node: HastNode): node is Extract<HastNode, { type: 'mdxjsEsm' }> {
	return node.type === 'mdxjsEsm';
}

function isMdxJsxFlowElement(
	node: HastNode,
): node is Extract<HastNode, { type: 'mdxJsxFlowElement' }> {
	return node.type === 'mdxJsxFlowElement';
}

function isMdxJsxTextElement(
	node: HastNode,
): node is Extract<HastNode, { type: 'mdxJsxTextElement' }> {
	return node.type === 'mdxJsxTextElement';
}

function isMdxExpression(node: HastNode) {
	return node.type === 'mdxFlowExpression' || node.type === 'mdxTextExpression';
}

type MdxJsxElementNode = Extract<HastNode, { type: 'mdxJsxFlowElement' | 'mdxJsxTextElement' }>;
type MdxJsxAttributeNode = MdxJsxElementNode['attributes'][number];
type EstreeNode = {
	readonly type: string;
	readonly [key: string]: unknown;
};

type RoutePartsContext = {
	readonly components: MdxComponent[];
	readonly id: string;
	readonly importedComponents: ReadonlyMap<string, MdxImportedComponent>;
};
