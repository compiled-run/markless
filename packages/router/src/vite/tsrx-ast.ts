import { parse } from '@markless/yuku';
import type { JSXAttribute, JSXTagName, SourceFile } from '@markless/yuku/yuku';

/** A module's tree, read as its path's language; throws a `SyntaxError` naming the first error, as a module that does not parse has no tree to read. */
export function parseSource(source: string, id: string): SourceFile {
	const path = id.replace(/\?.*$/s, '');
	const file = parse(source, { path, preserveParens: true, analyze: true });
	const error = file.diagnostics.find((diagnostic) => diagnostic.severity === 'error');
	if (error) throw new SyntaxError(`${error.message} (${error.start}:${error.end})`);
	return file;
}

export function jsxName(name: JSXTagName | JSXAttribute['name']): string | undefined {
	return name.type === 'JSXIdentifier' ? name.name : undefined;
}
