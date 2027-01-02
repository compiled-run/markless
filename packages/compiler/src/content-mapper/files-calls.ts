import type { Binding, CallExpression, Node, TSType } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { memberKey } from '../ast/nodes.ts';
import { analyzeModule, findAll, type AnalyzedModule } from '../js-ast.ts';
import { isMarklessSourceFile } from '../source-files.ts';

const CORE = '@markless/core';

/** Where another file finds a name: in the calling file itself, or where that file imports it from. */
export type TypeImport = {
	/** Null for the calling file. */
	readonly specifier: string | null;
	/** Null for every name of the module, as `import * as types` takes them. */
	readonly name: string | null;
};

/** The type of a `files<Post>()` call as another file can write it. */
export type CalledType = {
	readonly imports: readonly TypeImport[];
	/** The text of the type, with a number for each name that `imports` holds, and the file each `import('./post.ts')` in it names. */
	readonly parts: ReadonlyArray<string | number | { readonly specifier: string }>;
};

export type FilesCall = {
	readonly folder: string;
	/** Undefined when a name in the type cannot be reached from another file. */
	readonly type: CalledType | undefined;
	/** The first name that cannot be reached, and where the call writes it. */
	readonly hidden?: {
		readonly name: string;
		readonly start: number;
		readonly end: number;
		readonly isAtTopLevel: boolean;
	};
	/** Names of a page that its own text does not export, which `exposure` lets the files in the folder import. */
	readonly exposed: readonly string[];
};

// Not an identifier, so no editor suggests it as an import.
const exposedName = (name: string): string => `files() type ${name}`;

/** Added to what TypeScript reads of a page, so a type used in `files<Show>()` needs no `export`. */
export const exposure = (names: readonly string[]): string =>
	`\nexport type { ${names.map((name) => `${name} as ${JSON.stringify(exposedName(name))}`).join(', ')} };\n`;

/** The calls of `files` from `@markless/core` in one module; none in text that does not parse. */
export function filesCalls(source: string | Uint8Array, path: string): FilesCall[] | undefined {
	let module: AnalyzedModule;
	try {
		module = analyzeModule(source, { path });
	} catch {
		return undefined;
	}
	const calls: FilesCall[] = [];
	for (const { kind, name, specifier, local } of module.imports) {
		const isWhole = kind === 'namespace';
		if (specifier !== CORE || !(isWhole || (kind === 'named' && name === 'files'))) continue;
		for (const { node } of local?.references ?? []) {
			const member = module.parentOf(node);
			const callee = isWhole ? member : node;
			if (isWhole && (!is.MemberExpression(member) || memberKey(member) !== 'files'))
				continue;
			const call = callee && module.parentOf(callee);
			if (call?.type !== 'CallExpression' || call.callee !== callee) continue;
			const [folder] = call.arguments;
			const type = call.typeArguments?.params[0];
			if (folder?.type !== 'Literal' || typeof folder.value !== 'string' || !type) continue;
			calls.push({ folder: folder.value, ...calledType(module, call, type) });
		}
	}
	return calls;
}

function calledType(
	module: AnalyzedModule,
	call: CallExpression,
	type: TSType,
): Pick<FilesCall, 'type' | 'hidden' | 'exposed'> {
	const inside = (node: Node) => node.start >= type.start && node.end <= type.end;
	const imports = new Map<Binding, TypeImport>();
	const parts: Array<CalledType['parts'][number]> = [];
	const exposed = new Set<string>();
	let at = type.start;
	const files = findAll(type, 'TSImportType').flatMap((node) =>
		is.TSImportType(node) ? [node.source] : [],
	);
	const addFilesBefore = (end: number) => {
		for (let file = files[0]; file && file.start < end; file = files[0]) {
			files.shift();
			parts.push(module.source.slice(at, file.start), { specifier: file.value });
			at = file.end;
		}
	};
	for (const { node, binding } of module.references) {
		if (!binding || !inside(node) || binding.declarations.every(inside)) continue;
		const isAtTopLevel = binding.scope === module.rootScope;
		let found = imports.get(binding) ?? importOf(module, binding);
		if (!found && isAtTopLevel && isMarklessSourceFile(module.path ?? '')) {
			exposed.add(binding.name);
			found = { specifier: null, name: exposedName(binding.name) };
		}
		if (!found) {
			const list = exportedList(module, call);
			if (list) return { type: list, exposed: [] };
			const { start, end } = node;
			return {
				type: undefined,
				hidden: { name: binding.name, start, end, isAtTopLevel },
				exposed: [],
			};
		}
		imports.set(binding, found);
		addFilesBefore(node.start);
		parts.push(module.source.slice(at, node.start), [...imports.keys()].indexOf(binding));
		at = node.end;
	}
	addFilesBefore(type.end);
	parts.push(module.source.slice(at, type.end));
	return { type: { imports: [...imports.values()], parts }, exposed: [...exposed] };
}

function importOf(module: AnalyzedModule, binding: Binding): TypeImport | undefined {
	const { import: imported } = binding;
	if (imported?.kind === 'named' || imported?.kind === 'namespace')
		return {
			specifier: imported.specifier,
			name: imported.kind === 'namespace' ? null : imported.name,
		};
	const exported = exportedName(module, binding);
	return exported === undefined ? undefined : { specifier: null, name: exported };
}

function exportedName(module: AnalyzedModule, binding: Binding): string | undefined {
	const found = module.exports.find(
		(entry) => entry.kind === 'named' && entry.local === binding && entry.name !== null,
	);
	return found?.name ?? undefined;
}

/** The type read off `export const posts = files<Post>('./posts')`, for a `Post` only that file can name. */
function exportedList(module: AnalyzedModule, call: CallExpression): CalledType | undefined {
	const declarator = module.parentOf(call);
	if (declarator?.type !== 'VariableDeclarator' || declarator.init !== call) return undefined;
	if (!is.Identifier(declarator.id) || declarator.id.typeAnnotation) return undefined;
	const binding = module.bindingOf(declarator.id);
	const name = binding && exportedName(module, binding);
	if (!name) return undefined;
	return {
		imports: [{ specifier: null, name }],
		parts: [
			'typeof ',
			0,
			` extends ReadonlyArray<import('${CORE}').FileItem<infer Details>> ? Details : never`,
		],
	};
}

export const hiddenTypeMessage = (
	{ name, isAtTopLevel }: NonNullable<FilesCall['hidden']>,
	file: string,
): string =>
	isAtTopLevel
		? `\`${name}\` is only known inside ${file}. Write \`export\` in front of it there, so the files in the folder can be checked against it.`
		: `\`${name}\` is only known inside one function of ${file}. Move it to the top of that file${file.endsWith('.tsui') ? '' : ' and export it'}, so the files in the folder can be checked against it.`;
