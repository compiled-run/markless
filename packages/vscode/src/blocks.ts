import * as vscode from 'vscode';
import { inCode } from './closing-tag.ts';

const BLOCKS: ReadonlyArray<readonly [label: string, detail: string, snippet: string]> = [
	['@if', 'Show something when a condition is true', '@if (${1:condition}) {\n\t$0\n}'],
	[
		'@if … @else',
		'Show one thing or the other',
		'@if (${1:condition}) {\n\t$2\n} @else {\n\t$0\n}',
	],
	[
		'@for',
		'Repeat for each item in a list',
		'@for (const ${1:item} of ${2:items}; key ${1:item}.${3:id}) {\n\t$0\n}',
	],
	[
		'@for … index',
		'Repeat, with the position in the list',
		'@for (const ${1:item} of ${2:items}; index ${3:i}; key ${1:item}.${4:id}) {\n\t$0\n}',
	],
	[
		'@for … @empty',
		'Repeat, with something to show for an empty list',
		'@for (const ${1:item} of ${2:items}; key ${1:item}.${3:id}) {\n\t$4\n} @empty {\n\t$0\n}',
	],
	[
		'@switch',
		'Pick one of several',
		"@switch (${1:value}) {\n\t@case ${2:'one'}: {\n\t\t$3\n\t}\n\t@default: {\n\t\t$0\n\t}\n}",
	],
	['@try … @pending', 'Show something while data loads', '@try {\n\t$1\n} @pending {\n\t$0\n}'],
	[
		'@try … @pending … @catch',
		'Show something while data loads, and when it fails',
		'@try {\n\t$1\n} @pending {\n\t$2\n} @catch (${3:error}) {\n\t$0\n}',
	],
	['@{ }', 'Script and markup together', '@{\n\t$0\n}'],
	['@else', 'After @if', '@else {\n\t$0\n}'],
	['@else if', 'After @if', '@else if (${1:condition}) {\n\t$0\n}'],
	['@empty', 'After @for', '@empty {\n\t$0\n}'],
	['@case', 'Inside @switch', '@case ${1:value}: {\n\t$0\n}'],
	['@default', 'Inside @switch', '@default: {\n\t$0\n}'],
	['@pending', 'After @try', '@pending {\n\t$0\n}'],
	['@catch', 'After @try', '@catch (${1:error}) {\n\t$0\n}'],
];

/** Lists the blocks when `@` is typed in script or markup. */
export function registerBlocks(context: vscode.ExtensionContext): void {
	context.subscriptions.push(
		vscode.languages.registerCompletionItemProvider('tsui', { provideCompletionItems }, '@'),
	);
}

function provideCompletionItems(
	document: vscode.TextDocument,
	position: vscode.Position,
): vscode.CompletionItem[] | undefined {
	const line = document.lineAt(position.line).text.slice(0, position.character);
	// A block starts its line or follows a space or a bracket, so the @ of an address is text.
	const typed = /(?<![^\s>})])@\w*$/.exec(line);
	if (!typed) return;
	const start = position.with({ character: typed.index });
	if (!inCode(document.getText(), document.offsetAt(start))) return;
	return BLOCKS.map(([label, detail, snippet], order) => {
		const item = new vscode.CompletionItem(
			{ label, description: detail },
			vscode.CompletionItemKind.Snippet,
		);
		item.insertText = new vscode.SnippetString(snippet);
		// Typing `@{` is that block already: Enter after it breaks the line.
		item.filterText = label === '@{ }' ? '@' : label;
		item.sortText = String(order).padStart(2, '0');
		item.range = new vscode.Range(start, position);
		item.documentation = new vscode.MarkdownString().appendCodeblock(
			snippet.replace(/\$\{\d:([^}]*)\}|\$\d/g, '$1'),
			'tsui',
		);
		return item;
	});
}
