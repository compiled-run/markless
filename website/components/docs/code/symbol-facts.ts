// Go to definition and rename across a block's files, from the yuku analyzer's bindings, references and imports only.
import { core } from '@markless/yuku';
import { BindingFlags, Project, type Binding, type Node, type SourceFile as Module } from '../../../../packages/compiler/node_modules/yuku/dist/index.js';
import { analyzeModule as analyze } from '../../../../packages/compiler/src/js-ast.ts';
import type { Place, RenameAnswer } from './protocol.ts';

type Spanned = { readonly start: number; readonly end: number };
const span = (node: Node) => node as unknown as Spanned;
const field = <T>(node: Node | null | undefined, key: string) =>
	(node as unknown as Record<string, T> | null | undefined)?.[key];
const fileOf = (module: Module) => module.path!.slice(1);

/** The name's own characters in a name node, whose span also covers a type annotation such as `count: number`. */
function nameSpan(module: Module, node: Node): Spanned | undefined {
	const name = field<string>(node, 'name');
	const { start } = span(node);
	return name && module.source.slice(start, start + name.length) === name ? { start, end: start + name.length } : undefined;
}

/** Whether a name node is also a property's key, as in `{ value }`, so renaming the name would rename the key too. */
function inShorthand(module: Module, node: Node): boolean {
	let holder = module.parentOf(node);
	if (holder?.type === 'AssignmentPattern' && field<Node>(holder, 'left') === node) holder = module.parentOf(holder);
	return holder?.type === 'Property' && field<boolean>(holder, 'shorthand') === true;
}

/** The binding a name at `offset` declares or reads; in `{ a as b }` the imported `a` reads what the import names. */
function nameAt(module: Module, offset: number): { node: Node; binding: Binding } | undefined {
	const node = module.nodeAt(offset);
	if (!node || (node.type !== 'Identifier' && node.type !== 'JSXIdentifier')) return undefined;
	const parent = module.parentOf(node);
	const local = parent?.type === 'ImportSpecifier' ? field<Node>(parent, 'local') : undefined;
	// In `{ value }` the key and the name share one span; the name holds the binding.
	const value = parent?.type === 'Property' && field<boolean>(parent, 'shorthand') ? field<Node>(parent, 'value') : undefined;
	const named = value?.type === 'AssignmentPattern' ? field<Node>(value, 'left') : value;
	const binding = module.bindingOf(local ?? named ?? node) ?? module.referenceOf(named ?? node)?.binding;
	return binding ? { node, binding } : undefined;
}

const importOf = (binding: Binding) =>
	binding.has(BindingFlags.Import) ? binding.file.imports.find((entry) => entry.local === binding) : undefined;

/** Where the name at `offset` is declared: in the block file an import names, or at the import for a package. */
export function definitionAt(module: Module, offset: number): Place | null {
	const found = nameAt(module, offset);
	if (!found) return null;
	const record = importOf(found.binding);
	const definition = record?.resolvedFile ? found.binding.definition() : undefined;
	const binding = definition?.binding ?? found.binding;
	const declared = binding.declarations[0] && nameSpan(binding.file, binding.declarations[0]);
	return declared ? { file: fileOf(binding.file), ...declared } : null;
}

/** The binding a rename at `offset` changes, or why it cannot. */
export function renameTarget(module: Module, offset: number): Binding | string {
	const found = nameAt(module, offset);
	if (!found) return 'Put the caret on a name declared in this block to rename it.';
	const record = importOf(found.binding);
	if (!record) return found.binding;
	if (!record.resolvedFile) return `\`${found.binding.name}\` comes from \`${record.specifier}\`, so it is not renamed here.`;
	const imported = field<Node>(record.node, 'imported');
	// Renaming the imported name, or a name imported as itself, renames the export; an alias or a default import is local.
	const exported = imported && (span(found.node).start === span(imported).start || record.name === found.binding.name);
	return (exported && record.name && record.resolvedFile.resolveExport(record.name)?.binding) || found.binding;
}

type Edit = Spanned & { readonly module: Module };

/** Every name a rename of `target` rewrites (its declaration, its uses, the imports naming it as itself), or why one cannot be rewritten exactly. */
function renameSpans(project: Project, target: Binding): Edit[] | string {
	const edits: Edit[] = [];
	let refusal: string | undefined;
	const add = (module: Module, node: Node) => {
		const name = nameSpan(module, node);
		if (!name) refusal ??= `\`${target.name}\` is written in a way the editor cannot rename exactly, so nothing was renamed.`;
		else if (inShorthand(module, node)) refusal ??= `\`${target.name}\` is also a property name here, as in \`{ ${target.name} }\`, so renaming it would change which property it names. Nothing was renamed.`;
		else if (!edits.some((edit) => edit.module === module && edit.start === name.start)) edits.push({ module, ...name });
	};
	for (const declared of target.declarations) add(target.file, declared);
	for (const reference of target.references) add(target.file, reference.node);
	if (!target.has(BindingFlags.Import))
		for (const module of project.files.values())
			for (const record of module.imports) {
				if (record.resolvedFile !== target.file || record.name !== target.name) continue;
				if (target.file.resolveExport(record.name)?.binding !== target) continue;
				const imported = field<Node>(record.node, 'imported');
				const local = field<Node>(record.node, 'local');
				if (!imported || !local) continue;
				add(module, imported);
				if (span(imported).start === span(local).start && record.local)
					for (const reference of record.local.references) add(module, reference.node);
			}
	return refusal ?? edits;
}

/** The name at `offset` a rename would start from, or why there is none to rename. */
export function renameSiteAt(project: Project, module: Module, offset: number): (Spanned & { readonly name: string }) | { readonly refused: string } {
	const target = renameTarget(module, offset);
	if (typeof target === 'string') return { refused: target };
	const spans = renameSpans(project, target);
	if (typeof spans === 'string') return { refused: spans };
	const node = module.nodeAt(offset);
	const own = node && nameSpan(module, node);
	return own ? { ...own, name: field<string>(node, 'name')! } : { refused: 'Put the caret on a name declared in this block to rename it.' };
}

/** Whether `name` reads as one plain identifier, as the parser sees it. */
function isName(name: string): boolean {
	const parsed = analyze(`let ${name};`);
	const body = parsed.program.body as Node[];
	const id = field<Node>(field<Node[]>(body[0], 'declarations')?.[0], 'id');
	return parsed.diagnostics.length === 0 && body.length === 1 && id?.type === 'Identifier' && field<string>(id, 'name') === name;
}

/** Where `offset` of the old text lands after `edits`, which are sorted and each start a name. */
function shifted(edits: readonly Spanned[], offset: number, length: number): number {
	let at = offset;
	for (const edit of edits) if (edit.end <= offset) at += length - (edit.end - edit.start);
	return at;
}

/** A rename of the name at `offset` to `name`, as one edit per file, checked by analyzing the result. */
export function renameAt(
	project: Project,
	module: Module,
	offset: number,
	name: string,
	resolve: (specifier: string, importer: string) => string | false | null,
): RenameAnswer {
	const target = renameTarget(module, offset);
	if (typeof target === 'string') return { refused: target };
	if (name === target.name) return { edits: [] };
	if (!isName(name)) return { refused: `\`${name}\` cannot be a name here.` };
	const spans = renameSpans(project, target);
	if (typeof spans === 'string') return { refused: spans };
	if (target.scope.find(name)) return { refused: `\`${name}\` is already used here, so nothing was renamed.` };
	const byModule = new Map<Module, Edit[]>();
	for (const edit of spans) byModule.set(edit.module, [...(byModule.get(edit.module) ?? []), edit]);
	const check = new Project({ core, resolve });
	const sources = new Map<Module, string>();
	for (const current of project.files.values()) {
		const edits = (byModule.get(current) ?? []).sort((left, right) => left.start - right.start);
		let text = current.source;
		for (const edit of [...edits].reverse()) text = text.slice(0, edit.start) + name + text.slice(edit.end);
		sources.set(current, text);
		check.set(current.path!, text);
	}
	const refused = { refused: `Renaming \`${target.name}\` to \`${name}\` would change what the code means, so nothing was renamed.` };
	for (const [current, edits] of byModule) {
		const next = check.files.get(current.path!)!;
		if (next.diagnostics.length > 0)
			return { refused: `\`${name}\` is already used${current === target.file ? '' : ` in \`${fileOf(current)}\``}, so nothing was renamed.` };
		// Every name must still read the declaration it read before, moved by the rename; both lists run in source order.
		const after = next.references;
		if (after.length !== current.references.length) return refused;
		for (const [index, reference] of current.references.entries()) {
			const now = after[index]!;
			const home = (binding: Binding | null | undefined) => binding?.file.path;
			const declared = (binding: Binding | null | undefined, moved: boolean) => {
				const node = binding?.declarations[0];
				if (!node) return undefined;
				return moved && binding.file === current ? shifted(edits, span(node).start, name.length) : span(node).start;
			};
			if (shifted(edits, span(reference.node).start, name.length) !== span(now.node).start) return refused;
			if (home(reference.binding) !== home(now.binding)) return refused;
			if (declared(reference.binding, true) !== declared(now.binding, false) && home(now.binding) === current.path) return refused;
		}
	}
	const edits = [...byModule].map(([current, list]) => {
		const sorted = [...list].sort((left, right) => left.start - right.start);
		const start = sorted[0]!.start;
		const end = sorted.at(-1)!.end;
		const value = sources.get(current)!.slice(start, shifted(sorted, end, name.length));
		return { file: fileOf(current), start, end, value };
	});
	const own = (byModule.get(module) ?? []).sort((left, right) => left.start - right.start);
	const within = own.find((edit) => edit.start <= offset && offset <= edit.end);
	const caret = within ? shifted(own, within.start, name.length) + Math.min(offset - within.start, name.length) : shifted(own, offset, name.length);
	return { edits, caret };
}
