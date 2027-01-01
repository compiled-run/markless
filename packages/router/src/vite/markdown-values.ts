import { isMarkdownImport, sourceOfNamedImport } from '@markless/compiler/source-files';
import type { Plugin } from 'vite';
import { moduleExportName, parseModule } from '../../../bundler/src/parse-module.ts';

const NAMES_MARKDOWN = /\.mdx?["']/;

/**
 * A script that imports `frontmatter` or `md` of a Markdown file reads the module each lives in, as a component does,
 * so the file's component and its styles never follow a script that only reads a title.
 */
export function markdownValuesPlugin(): Plugin {
	return {
		name: 'markless-router:markdown-values',
		enforce: 'pre',
		transform: {
			order: 'pre',
			filter: {
				id: { include: /\.[cm]?[jt]sx?(?:$|\?)/, exclude: /^\0|^virtual:|[\\/]node_modules[\\/]/ },
				code: NAMES_MARKDOWN,
			},
			async handler(code, id) {
				const read = await readValuesApart(
					code,
					id,
					// An import that leads nowhere keeps the name it was written with, for the error that says so.
					async (from) => (await this.resolve(from, id, { skipSelf: true })) !== null,
				);
				return read === code ? null : { code: read, map: null };
			},
		},
	};
}

/** `code` with each `frontmatter` and `md` imported or re-exported from a Markdown file read from its own module, on the same line. */
export async function readValuesApart(
	code: string,
	id: string,
	found: (specifier: string) => Promise<boolean>,
): Promise<string> {
	const { program, errors } = parseModule(code, id.split('?')[0]);
	if (errors.length > 0) return code;
	let read = '';
	let end = 0;
	for (const statement of program.body) {
		if (statement.type !== 'ImportDeclaration' && statement.type !== 'ExportNamedDeclaration') continue;
		const from = statement.source?.value;
		if (!from || !isMarkdownImport(from)) continue;
		const isImport = statement.type === 'ImportDeclaration';
		if ((isImport ? statement.importKind : statement.exportKind) === 'type') continue;
		const kept: string[] = [];
		const apart = new Map<string, string[]>();
		let first = '';
		for (const specifier of statement.specifiers) {
			const text = code.slice(specifier.start, specifier.end);
			if (specifier.type === 'ImportDefaultSpecifier' || specifier.type === 'ImportNamespaceSpecifier') {
				first = first ? `${first}, ${text}` : text;
				continue;
			}
			const name = moduleExportName(
				specifier.type === 'ImportSpecifier' ? specifier.imported : specifier.local,
			);
			const source = sourceOfNamedImport(from, name);
			if (source === from) kept.push(text);
			else apart.set(source, [...(apart.get(source) ?? []), text]);
		}
		if (apart.size === 0 || !(await found(from))) continue;
		const keyword = isImport ? 'import' : 'export';
		const names = [first, ...(kept.length > 0 ? [`{ ${kept.join(', ')} }`] : [])].filter(Boolean);
		const statements = [
			...(names.length > 0 ? [`${keyword} ${names.join(', ')} from ${JSON.stringify(from)};`] : []),
			...[...apart].map(
				([source, list]) => `${keyword} { ${list.join(', ')} } from ${JSON.stringify(source)};`,
			),
		].join(' ');
		const lines = code.slice(statement.start, statement.end).split('\n').length - 1;
		read += `${code.slice(end, statement.start)}${statements}${'\n'.repeat(lines)}`;
		end = statement.end;
	}
	return read + code.slice(end);
}
