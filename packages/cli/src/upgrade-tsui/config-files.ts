import type { Node } from 'jsonc-parser';
import { basename } from 'pathe';
import { isMap, isScalar, parseDocument, visit } from 'yaml';
import {
	applyEdits,
	OLD_ENDING,
	REMOVED_PACKAGE,
	REMOVED_PLUGIN,
	REMOVED_PLUGINS,
	renamedAlias,
	renamedGlob,
	renamedPackage,
	renamedPackageSpecifier,
	renamedVersion,
	type Edit,
} from './endings.ts';
import {
	jsonTree,
	nodeAt,
	propertiesOf,
	removeEntry,
	replaceString,
	stringsIn,
	type Property,
} from './json.ts';
import type { Resolver } from './resolver.ts';

export type ConfigResult = { readonly text: string } | { readonly problem: string };

export const GIT_ATTRIBUTES_LINE = '*.tsui linguist-language=TSRX -linguist-detectable';
const MAPPER = '{ "package": "@markless/compiler", "extensions": [".tsui"] }';
const OLD_EXTENSION = 'tsrx.tsrx-vscode-plugin';
const NEW_EXTENSION = 'compiled.tsui';
const CLOSING_TAGS = 'tsrx.autoClosingTags.enabled';
/** The first TypeScript that reads pages through a content mapper is 7.1. */
export const TYPESCRIPT_VERSION = '7.1.2';
const INSTALLED_LISTS = [
	['dependencies'],
	['devDependencies'],
	['peerDependencies'],
	['optionalDependencies'],
] as const;
const DEPENDENCY_LISTS = [
	...INSTALLED_LISTS,
	['peerDependenciesMeta'],
	['overrides'],
	['resolutions'],
	['pnpm', 'overrides'],
] as const;

type DependencyList = (typeof DEPENDENCY_LISTS)[number];
type Rewrite = (source: string, path: string, resolve: Resolver) => ConfigResult;

/** How each kind of config file changes; a file no rule knows is only read for mentions. */
export function configRewrite(path: string): Rewrite | undefined {
	const name = basename(path);
	if (name === 'package.json') return json(rewritePackage);
	if (/^[jt]sconfig.*\.json$/.test(name)) return json(rewriteTsconfig);
	if (/(?:^|\/)\.vscode\/settings\.json$/.test(path)) return json(rewriteVsCodeSettings);
	if (/(?:^|\/)\.vscode\/extensions\.json$/.test(path)) return json(rewriteVsCodeExtensions);
	if (/(?:^|\/)\.zed\/settings\.json$/.test(path)) return json(rewriteZedSettings);
	if (/^(?:\.oxlintrc|\.oxfmtrc|\.eslintrc|\.prettierrc|biome)(?:\.jsonc?)?$/.test(name))
		return json(rewriteLintConfig);
	if (/^\.(?:eslint|prettier|oxlint|oxfmt)ignore$/.test(name))
		return (source) => ({ text: rewriteLines(source, renamedGlob) });
	if (name === '.gitattributes')
		return (source) => ({ text: rewriteLines(source, renamedAttribute) });
	if (name === '.editorconfig')
		return (source) => ({ text: rewriteLines(source, renamedSection) });
	if (name === 'pnpm-workspace.yaml') return rewritePnpmWorkspace;
	return undefined;
}

const json =
	(rewrite: (source: string, tree: Node, path: string, resolve: Resolver) => string): Rewrite =>
	(source, path, resolve) => {
		if (!/tsrx/i.test(source) && !REMOVED_PLUGINS.some((name) => source.includes(name)))
			return { text: source };
		const tree = jsonTree(source);
		return tree
			? { text: rewrite(source, tree, path, resolve) }
			: { problem: 'is not valid JSON, so its settings cannot be changed' };
	};

/** Applies one change at a time, each on the text the last one left, so no two edits meet. */
function inSteps(
	source: string,
	steps: ReadonlyArray<(tree: Node, text: string) => Edit[]>,
): string {
	let text = source;
	for (const step of steps) text = applyEdits(text, step(jsonTree(text)!, text));
	return text;
}

function rewriteTsconfig(source: string): string {
	const hadPlugin = pluginEntries(jsonTree(source)!).length > 0;
	return inSteps(source, [
		(tree, text) => {
			const plugins = nodeAt(tree, 'compilerOptions', 'plugins');
			const [first] = pluginEntries(tree);
			if (!first) return [];
			// With only our plugins in it, the whole list goes.
			return pluginEntries(tree).length === plugins?.children?.length
				? removeEntry(text, plugins.parent!)
				: removeEntry(text, first);
		},
		(tree, text) => {
			const [first] = pluginEntries(tree);
			return first ? removeEntry(text, first) : [];
		},
		(tree) =>
			hadPlugin && !nodeAt(tree, 'contentMappers')
				? [{ start: tree.offset + 1, end: tree.offset + 1, text: firstEntry(source, tree) }]
				: [],
		(tree) =>
			(nodeAt(tree, 'contentMappers')?.children ?? [])
				.filter(readsOldEnding)
				.map((mapper) => ({
					start: mapper.offset,
					end: mapper.offset + mapper.length,
					text: mapperText(source, mapper),
				})),
		(tree, text) => {
			const block = propertiesOf(tree).find((property) => property.key === 'tsrx');
			return block ? removeEntry(text, block.node) : [];
		},
		(tree) => [
			...['include', 'exclude', 'files'].flatMap((list) => renameGlobs(nodeAt(tree, list))),
			...renameGlobs(nodeAt(tree, 'compilerOptions', 'paths')),
			...propertiesOf(nodeAt(tree, 'compilerOptions', 'paths')).flatMap(renameGlobKey),
		],
	]);
}

const pluginEntries = (tree: Node): Node[] =>
	(nodeAt(tree, 'compilerOptions', 'plugins')?.children ?? []).filter((entry) =>
		REMOVED_PLUGINS.includes(String(nodeAt(entry, 'name')?.value)),
	);

/** The content mapper as the first entry of a tsconfig, with the file's own indentation. */
function firstEntry(source: string, tree: Node): string {
	const newline = source.includes('\r\n') ? '\r\n' : '\n';
	const indent = /\n([ \t]+)\S/.exec(source)?.[1] ?? '\t';
	const comma = tree.children?.length ? ',' : '';
	return `${newline}${indent}"contentMappers": [${MAPPER}]${comma}`;
}

function readsOldEnding(mapper: Node): boolean {
	const name = nodeAt(mapper, 'package')?.value;
	if (name === REMOVED_PACKAGE) return true;
	const endings = nodeAt(mapper, 'extensions')?.children ?? [];
	return name === '@markless/compiler' && endings.some((ending) => ending.value === OLD_ENDING);
}

/** The entry as `@markless/compiler` takes it, laid out as the old one was. */
function mapperText(source: string, mapper: Node): string {
	const text = source.slice(mapper.offset, mapper.offset + mapper.length);
	const properties = propertiesOf(mapper);
	const last = properties.at(-1);
	if (!text.includes('\n') || !last) return MAPPER;
	const newline = text.includes('\r\n') ? '\r\n' : '\n';
	const indent = /[ \t]*$/.exec(source.slice(0, properties[0]!.node.offset))![0];
	const close = /[ \t]*$/.exec(source.slice(0, mapper.offset + mapper.length - 1))![0];
	const edits: Edit[] = [];
	const tree = jsonTree(text)!;
	for (const { key, value } of propertiesOf(tree)) {
		if (key === 'package') edits.push(replaceString(value, '@markless/compiler'));
		if (key === 'extensions')
			edits.push({
				start: value.offset,
				end: value.offset + value.length,
				text: '[".tsui"]',
			});
	}
	let result = applyEdits(text, edits);
	for (const { key } of properties) {
		if (key === 'package' || key === 'extensions') continue;
		const entry = propertiesOf(jsonTree(result)!).find((property) => property.key === key)!;
		result = applyEdits(result, removeEntry(result, entry.node));
	}
	return properties.some((property) => property.key === 'extensions')
		? result
		: `{${newline}${indent}"package": "@markless/compiler",${newline}${indent}"extensions": [".tsui"]${newline}${close}}`;
}

const renameGlobs = (node: Node | undefined): Edit[] =>
	stringsIn(node).flatMap((entry) => {
		const renamed = renamedGlob(String(entry.value));
		return renamed ? [replaceString(entry, renamed)] : [];
	});

function renameGlobKey({ key, keyNode }: Property): Edit[] {
	const renamed = renamedGlob(key);
	return renamed ? [replaceString(keyNode, renamed)] : [];
}

function rewriteVsCodeSettings(source: string, tree: Node): string {
	const edits: Edit[] = [];
	const visitNode = (node: Node, parentKey: string) => {
		for (const property of propertiesOf(node)) {
			const { key, keyNode, value } = property;
			if (key === CLOSING_TAGS)
				edits.push(replaceString(keyNode, CLOSING_TAGS.replace('tsrx', 'tsui')));
			else if (key === '[tsrx]') edits.push(replaceString(keyNode, '[tsui]'));
			else if (key === 'tsrx' && parentKey === 'emmet.includeLanguages')
				edits.push(replaceString(keyNode, 'tsui'));
			else edits.push(...renameGlobKey(property));
			visitNode(value, key);
		}
		if (node.type === 'array')
			for (const child of node.children ?? []) visitNode(child, parentKey);
		if (node.type !== 'string') return;
		const text = String(node.value);
		const renamed =
			text === 'tsrx'
				? 'tsui'
				: (renamedGlob(text) ??
					text.replace('node_modules/@tsrx/oxc/', 'node_modules/@markless/oxc/'));
		if (renamed !== text) edits.push(replaceString(node, renamed));
	};
	visitNode(tree, '');
	return applyEdits(source, edits);
}

function rewriteVsCodeExtensions(source: string): string {
	const isOld = (node: Node) => String(node.value).toLowerCase() === OLD_EXTENSION;
	const list = (tree: Node) => stringsIn(nodeAt(tree, 'recommendations'));
	return inSteps(source, [
		(tree, text) => {
			const hasNew = list(tree).some(
				(node) => String(node.value).toLowerCase() === NEW_EXTENSION,
			);
			const old = list(tree).find(isOld);
			if (!old) return [];
			return hasNew ? removeEntry(text, old) : [replaceString(old, NEW_EXTENSION)];
		},
	]);
}

function rewriteZedSettings(source: string, tree: Node): string {
	const edits = stringsIn(nodeAt(tree, 'file_types')).flatMap((node) => {
		const text = String(node.value);
		const renamed = text === 'tsrx' ? 'tsui' : renamedGlob(text);
		return renamed ? [replaceString(node, renamed)] : [];
	});
	const globalPlugins = [
		'lsp',
		'vtsls',
		'settings',
		'vtsls',
		'tsserver',
		'globalPlugins',
	] as const;
	return inSteps(applyEdits(source, edits), [
		(after, text) => {
			const plugin = nodeAt(after, ...globalPlugins)?.children?.find(
				(entry) => nodeAt(entry, 'name')?.value === REMOVED_PLUGIN,
			);
			return plugin ? removeEntry(text, plugin) : [];
		},
	]);
}

const LINT_LISTS = new Set([
	'excludeFiles',
	'files',
	'ignore',
	'ignorePatterns',
	'include',
	'includes',
]);

function rewriteLintConfig(source: string, tree: Node): string {
	const edits: Edit[] = [];
	const visitNode = (node: Node) => {
		for (const { key, value } of propertiesOf(node))
			if (LINT_LISTS.has(key) && value.type !== 'object') edits.push(...renameGlobs(value));
			else visitNode(value);
		if (node.type === 'array') (node.children ?? []).forEach(visitNode);
	};
	visitNode(tree);
	return applyEdits(source, edits);
}

function rewritePackage(source: string, before: Node, path: string, resolve: Resolver): string {
	const hadPlugin = INSTALLED_LISTS.some((list) => nodeAt(before, ...list, REMOVED_PLUGIN));
	return inSteps(source, [
		...DEPENDENCY_LISTS.map(
			(list) => (tree: Node, text: string) => replacePlugin(tree, text, list),
		),
		(tree) => (hadPlugin ? INSTALLED_LISTS.flatMap((list) => newTypeScript(tree, list)) : []),
		...DEPENDENCY_LISTS.map(
			(list) => (tree: Node, text: string) => renameDependencies(text, nodeAt(tree, ...list)),
		),
		(tree) =>
			propertiesOf(nodeAt(tree, 'scripts'))
				.map(({ value }) => ({ value, script: renamedScript(String(value.value)) }))
				.filter(({ value, script }) => script !== value.value)
				.map(({ value, script }) => replaceString(value, script)),
		(tree) => {
			const places = [
				...[
					'main',
					'module',
					'browser',
					'types',
					'typings',
					'bin',
					'files',
					'sideEffects',
					'exports',
					'imports',
				].map((key) => nodeAt(tree, key)),
				nodeAt(tree, 'publishConfig', 'exports'),
			];
			return places.flatMap((place) => [
				...renamePaths(place, path, resolve),
				...renamePathKeys(place),
			]);
		},
	]);
}

/** A package.json script with the renamed packages and the TypeScript that replaced `markless-tsc`. */
const renamedScript = (script: string) =>
	script
		.replace(/@tsrx\/[\w./-]+(?![\w./@-])/g, (name) => renamedPackageSpecifier(name) ?? name)
		.replace(/(?<=^|[\s;&|(])markless-tsc(?=$|[\s;&|)])/g, 'tsc --runExternalCode');

/** Puts `@markless/compiler` in the plugin's place, or takes the plugin out where the compiler is known already. */
function replacePlugin(tree: Node, text: string, list: DependencyList): Edit[] {
	const plugin = propertiesOf(nodeAt(tree, ...list)).find(({ key }) => key === REMOVED_PLUGIN);
	if (!plugin) return [];
	const has = (name: string) =>
		INSTALLED_LISTS.map((each) => nodeAt(tree, ...each, name)).find(Boolean);
	const version = [has('@markless/core'), has('@markless/router'), plugin.value]
		.map((node) => String(node?.value))
		.find((spec) => /^[~^]?\d/.test(spec));
	const isInstalled = INSTALLED_LISTS.some((each) => each === list);
	if (!isInstalled || !version || has('@markless/compiler'))
		return removeEntry(text, plugin.node);
	const { offset, length } = plugin.node;
	return [
		{
			start: offset,
			end: offset + length,
			text: `"@markless/compiler": ${JSON.stringify(version)}`,
		},
	];
}

function newTypeScript(tree: Node, list: DependencyList): Edit[] {
	const node = nodeAt(tree, ...list, 'typescript');
	const old = /^([~^]?)[1-6](?:\.|$)/.exec(String(node?.value));
	return node && old ? [replaceString(node, old[1]! + TYPESCRIPT_VERSION)] : [];
}

function renamePaths(node: Node | undefined, path: string, resolve: Resolver): Edit[] {
	return stringsIn(node).flatMap((entry) => {
		const text = String(entry.value);
		const renamed = renamedGlob(text);
		const isPattern = text.includes('*');
		const isFile = resolve(text.startsWith('.') ? text : `./${text}`, path)?.endsWith(
			OLD_ENDING,
		);
		return renamed && (isPattern || isFile) ? [replaceString(entry, renamed)] : [];
	});
}

const renamePathKeys = (node: Node | undefined): Edit[] =>
	propertiesOf(node)
		.filter(({ key }) => key.startsWith('.') || key.startsWith('#'))
		.flatMap(renameGlobKey);

/** Renames and drops entries, and keeps the list in alphabetical order when it was. */
function renameDependencies(source: string, list: Node | undefined): Edit[] {
	const properties = propertiesOf(list);
	const present = new Set(properties.map(({ key }) => key));
	const dropped = properties.find(
		({ key }) => key === REMOVED_PACKAGE || present.has(renamedPackage(key) ?? ''),
	);
	if (list && dropped) {
		const text = applyEdits(source, removeEntry(source, dropped.node));
		const rest = jsonTree(text)!;
		const listAfter = findSame(rest, list);
		return [
			{
				start: 0,
				end: source.length,
				text: applyEdits(text, renameDependencies(text, listAfter)),
			},
		];
	}
	const entries = properties.map(({ key, value, node }) => {
		const text = source.slice(node.offset, node.offset + node.length);
		const name = renamedPackage(key);
		const spec = value.type === 'string' ? String(value.value) : undefined;
		const newSpec = spec && (name ? renamedVersion(key, spec) : renamedAlias(spec));
		if (!name && !newSpec) return { key, text };
		const between = source.slice(node.offset + JSON.stringify(key).length, value.offset);
		const valueText = newSpec
			? JSON.stringify(newSpec)
			: source.slice(value.offset, value.offset + value.length);
		return { key: name ?? key, text: JSON.stringify(name ?? key) + between + valueText };
	});
	const inOrder = properties.every(
		({ key }, index) => index === 0 || properties[index - 1]!.key < key,
	);
	const written = inOrder
		? entries.toSorted((left, right) => (left.key < right.key ? -1 : 1))
		: entries;
	return properties.flatMap(({ node }, index) => {
		const edit = {
			start: node.offset,
			end: node.offset + node.length,
			text: written[index]!.text,
		};
		return source.slice(edit.start, edit.end) === edit.text ? [] : [edit];
	});
}

const findSame = (tree: Node, list: Node): Node | undefined => {
	if (tree.offset === list.offset && tree.type === list.type) return tree;
	for (const child of tree.children ?? []) {
		const found = findSame(child, list);
		if (found) return found;
	}
	return undefined;
};

/** Changes the lines of an ignore file one by one, comments left alone. */
const rewriteLines = (source: string, rewrite: (line: string) => string | undefined) =>
	source
		.split('\n')
		.map((line) => {
			const text = line.trimEnd();
			return text.startsWith('#') ? line : (rewrite(text) ?? text) + line.slice(text.length);
		})
		.join('\n');

function renamedAttribute(line: string): string | undefined {
	const [pattern = ''] = line.split(/\s/, 1);
	const renamed = renamedGlob(pattern);
	return renamed && renamed + line.slice(pattern.length);
}

function renamedSection(line: string): string | undefined {
	const section = /^\[(.*)\]$/.exec(line);
	const renamed = section && renamedGlob(section[1]!);
	return renamed ? `[${renamed}]` : undefined;
}

export function withGitAttributes(source: string | undefined): string {
	if (source === undefined || source === '') return `${GIT_ATTRIBUTES_LINE}\n`;
	if (source.split('\n').some((line) => line.trim() === GIT_ATTRIBUTES_LINE)) return source;
	const newline = source.includes('\r\n') ? '\r\n' : '\n';
	return `${source}${source.endsWith('\n') ? '' : newline}${GIT_ATTRIBUTES_LINE}${newline}`;
}

function rewritePnpmWorkspace(source: string): ConfigResult {
	if (!source.includes('@tsrx/')) return { text: source };
	const document = parseDocument(source);
	if (document.errors.length)
		return { problem: 'is not valid YAML, so its settings cannot be changed' };
	const edits: Edit[] = [];
	const replace = (
		node: { range?: readonly [number, number, number] | null; type?: string },
		text: string,
	) => {
		if (!node.range) return;
		const [start, end] = node.range;
		const quote =
			/^['"]/.exec(source.slice(start, end))?.[0] ?? (text.startsWith('@') ? "'" : '');
		edits.push({ start, end, text: quote + text + quote });
	};
	visit(document, {
		Pair(_, pair, ancestors) {
			if (!isScalar(pair.key)) return;
			const name = String(pair.key.value);
			const version =
				isScalar(pair.value) && typeof pair.value.value === 'string'
					? pair.value.value
					: undefined;
			const parent = ancestors.at(-1);
			if (
				name === REMOVED_PACKAGE &&
				pair.key.range &&
				isScalar(pair.value) &&
				isMap(parent) &&
				!parent.flow
			) {
				const start = source.lastIndexOf('\n', pair.key.range[0]) + 1;
				const newline = source.indexOf('\n', pair.value.range![1]);
				edits.push({ start, end: newline === -1 ? source.length : newline + 1, text: '' });
				return visit.SKIP;
			}
			const renamed = renamedPackage(name);
			if (renamed) replace(pair.key, renamed);
			if (version === undefined || !isScalar(pair.value)) return;
			const newVersion = renamed ? renamedVersion(name, version) : renamedAlias(version);
			if (newVersion && newVersion !== version) replace(pair.value, newVersion);
		},
		Scalar(key, node) {
			if (typeof key !== 'number' || typeof node.value !== 'string') return;
			const renamed = renamedPackage(node.value);
			if (renamed) replace(node, renamed);
		},
	});
	return { text: applyEdits(source, edits) };
}
