import assert from 'node:assert/strict';
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { styleChecks, styleTypeChecks } from './style-checks.ts';

type Token = { readonly c: string; readonly t: string };
const fixture = join(import.meta.dirname, 'fixture');
const report = (line: string) => appendFileSync(process.env.TSUI_RESULTS!, `${line}\n`);
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

const open = async (content: string) => {
	const document = await vscode.workspace.openTextDocument({ language: 'tsui', content });
	const editor = await vscode.window.showTextDocument(document);
	return { document, editor };
};
const cursorAt = (editor: vscode.TextEditor, offset: number) => {
	const position = editor.document.positionAt(offset);
	editor.selection = new vscode.Selection(position, position);
};
const type = async (text: string) => {
	for (const char of text) await vscode.commands.executeCommand('type', { text: char });
};

const LABELS =
	'@if|@if … @else|@for|@for … index|@for … @empty|@switch|@try … @pending|@try … @pending … @catch|@{ }|@else|@else if|@empty|@case|@default|@pending|@catch'.split(
		'|',
	);
const labelOf = ({ label }: vscode.CompletionItem) =>
	typeof label === 'string' ? label : label.label;
const blocksAt = async (document: vscode.TextDocument, offset: number) => {
	const { items } = await vscode.commands.executeCommand<vscode.CompletionList>(
		'vscode.executeCompletionItemProvider',
		document.uri,
		document.positionAt(offset),
		'@',
	);
	return items.filter((item) => labelOf(item).startsWith('@'));
};

const checks: Record<string, () => Promise<void>> = {
	'the extension under test is the installed one'() {
		const extension = vscode.extensions.getExtension('compiled.tsui');
		assert.ok(extension, 'compiled.tsui is not installed');
		assert.match(extension.extensionPath, /compiled\.tsui-[\d.]+$/);
		return Promise.resolve();
	},
	async 'a .tsui file opens as TSUI'() {
		const document = await vscode.workspace.openTextDocument(join(fixture, 'Counter.tsui'));
		assert.equal(document.languageId, 'tsui');
		await vscode.window.showTextDocument(document);
		await wait(500);
		assert.equal(vscode.extensions.getExtension('compiled.tsui')!.isActive, true);
	},
	async 'the tokens have the scopes themes colour'() {
		for (const [file, expected] of Object.entries({
			'Counter.tsui': [
				['@{', 'keyword.control.directive.tsui'],
				['let', 'storage.type.js'],
				['state', 'entity.name.function.js'],
				['button', 'entity.name.tag.js'],
				['onClick', 'entity.other.attribute-name.js'],
				['Pressed ', 'meta.jsx.children.js'],
				['++', 'keyword.operator.increment.js'],
			],
			'Board.tsui': [
				['type', 'storage.type.type.js'],
				['Seat', 'entity.name.type'],
				['string', 'support.type.primitive.js'],
				['readonly', 'storage.modifier.js'],
				['@if', 'keyword.control.directive.tsui'],
				['@for', 'keyword.control.directive.tsui'],
				['@empty', 'keyword.control.directive.tsui'],
				['@else', 'keyword.control.directive.tsui'],
				['@try', 'keyword.control.directive.tsui'],
				['@catch', 'keyword.control.directive.tsui'],
				['key', 'keyword.operator.expression.js'],
				['section', 'entity.name.tag.js'],
				['class', 'entity.other.attribute-name.js'],
				['Total', 'support.class.component.js'],
				[' the head ', 'comment.block.js'],
				[' a line of its own', 'comment.line.double-slash.js'],
				['https://markless.dev', 'meta.jsx.children.js'],
				['color', 'support.type.property-name.css'],
				['component', 'variable.other.constant.js'],
			],
		})) {
			const uri = vscode.Uri.file(join(fixture, file));
			const tokens = (await vscode.commands.executeCommand(
				'_workbench.captureSyntaxTokens',
				uri,
			)) as Token[];
			if (process.env.TSUI_TOKENS)
				report(tokens.map(({ c, t }) => `${JSON.stringify(c)} ${t}`).join('\n'));
			assert.ok(tokens.every(({ t }) => t.startsWith('source.tsui') && !t.includes('tsrx')));
			for (const [content, scope] of expected as [string, string][]) {
				const found = tokens.filter(({ c }) => c === content);
				// A keyword's @ and its word can be two tokens.
				const parts = found.length
					? found
					: tokens.filter(({ c }, at) => c + (tokens[at + 1]?.c ?? '') === content);
				assert.ok(
					parts.some(({ t }) => t.includes(scope)),
					`${file}: ${content} is ${JSON.stringify(parts.map(({ t }) => t))}, not ${scope}`,
				);
			}
			const last = tokens.filter(({ c }) => c.trim()).at(-1)!;
			assert.equal(
				last.t.includes('meta.tag') || last.t.includes('directive.if'),
				false,
				'the last line is still in an element',
			);
		}
	},
	async 'typing <div> closes it once and undo takes it back'() {
		const { document, editor } = await open('export function App() @{\n\t\n}\n');
		cursorAt(editor, 26);
		await type('<div>');
		await wait(600);
		assert.equal(document.getText(), 'export function App() @{\n\t<div></div>\n}\n');
		// The typed letter shows where the cursor is: the position an extension reads can lag.
		await type('a');
		assert.equal(document.lineAt(1).text, '\t<div>a</div>');
		await vscode.commands.executeCommand('undo');
		await vscode.commands.executeCommand('undo');
		assert.doesNotMatch(document.getText(), /<\/div>/);
	},
	async 'typing > leaves comparisons, arrows, closed and void elements'() {
		for (const [before, typed, after] of [
			['export function App() @{\n\tif (1 ', '>', '\n}'],
			['const f = () =', '>', ''],
			['export function App() @{\n\t<div', '>', '</div>\n}'],
			['export function App() @{\n\t<br', '>', '\n}'],
		] as const) {
			const { document, editor } = await open(before + after);
			cursorAt(editor, before.length);
			await type(typed);
			await wait(300);
			assert.equal(document.getText(), before + typed + after);
		}
	},
	async 'the closing tag has a setting'() {
		const settings = vscode.workspace.getConfiguration('tsui');
		await settings.update('autoClosingTags.enabled', false, vscode.ConfigurationTarget.Global);
		try {
			const { document, editor } = await open('');
			cursorAt(editor, 0);
			await type('<p>');
			await wait(300);
			assert.equal(document.getText(), '<p>');
		} finally {
			await settings.update(
				'autoClosingTags.enabled',
				undefined,
				vscode.ConfigurationTarget.Global,
			);
		}
	},
	async 'brackets close and match, @{ included'() {
		const { document, editor } = await open('export function App() @');
		cursorAt(editor, document.getText().length);
		await type('{');
		assert.equal(document.getText(), 'export function App() @{}');
		await type('\n');
		assert.match(document.getText(), /^export function App\(\) @\{\n[\t ]+\n\}$/);
		const board = await vscode.window.showTextDocument(
			vscode.Uri.file(join(fixture, 'Counter.tsui')),
		);
		const text = board.document.getText();
		cursorAt(board, text.indexOf('{', text.indexOf('@{')));
		await vscode.commands.executeCommand('editor.action.jumpToBracket');
		assert.equal(board.document.offsetAt(board.selection.active), text.lastIndexOf('}'));
	},
	async 'comments toggle in code and in elements'() {
		for (const [source, line, expected] of [
			['export function App() @{\n\tlet a = 1;\n}', 1, '\t// let a = 1;'],
			[
				'export function App() @{\n\t<main>\n\t\t<p>a</p>\n\t</main>\n}',
				2,
				'\t\t// <p>a</p>',
			],
		] as const) {
			const { document, editor } = await open(source);
			cursorAt(editor, document.offsetAt(new vscode.Position(line, 3)));
			await vscode.commands.executeCommand('editor.action.commentLine');
			assert.equal(document.lineAt(line).text, expected);
			await vscode.commands.executeCommand('editor.action.commentLine');
			assert.equal(document.getText(), source);
		}
	},
	async 'typing @ lists the blocks in markup and script'() {
		for (const [before, after] of [
			['export function App() @{\n\t<main>\n\t\t', '\n\t</main>\n}\n'],
			['export function App() @{\n\tlet n = 1;\n\t', '\n}\n'],
			['export function App() ', '\n'],
		] as const) {
			const { document } = await open(`${before}@${after}`);
			assert.deepEqual((await blocksAt(document, before.length + 1)).map(labelOf), LABELS);
		}
	},
	async 'typing @ lists nothing in strings, comments, tags and styles'() {
		for (const before of [
			"import { state } from '@",
			"import { state } from ' @",
			'// @',
			'/* a\n @',
			'const t = `a\n @',
			'export function App() @{\n\t<main>\n\t\t// @',
			'export function App() @{\n\t<main>\n\t\t{/* @',
			'export function App() @{\n\t<main @',
			'export function App() @{\n\t<main title=" @',
			'export function App() @{\n\t<p>me@',
			'export function App() @{\n\t<style>\n\t\t@',
		]) {
			const { document } = await open(`${before}\n`);
			assert.deepEqual((await blocksAt(document, before.length)).map(labelOf), [], before);
		}
	},
	async 'every block can be inserted'() {
		const main = (inside: string) =>
			`export default function Page({ items, value, condition }: any) @{\n\t<main>\n\t\t${inside}\n\t</main>\n}\n`;
		const around: Record<string, string> = {
			'@else': '@if (condition) {\n\t\t} @',
			'@else if': '@if (condition) {\n\t\t} @',
			'@empty': '@for (const item of items; key item.id) {\n\t\t} @',
			'@case': '@switch (value) {\n\t\t\t@\n\t\t}',
			'@default': '@switch (value) {\n\t\t\t@\n\t\t}',
			'@pending': '@try {\n\t\t} @',
			'@catch': '@try {\n\t\t} @',
		};
		for (const [at, label] of LABELS.entries()) {
			const source = main(around[label] ?? '@');
			const { document, editor } = await open(source);
			const offset = source.search(/@(?=\n)/) + 1;
			const block = (await blocksAt(document, offset))[at]!;
			assert.equal(labelOf(block), label);
			await editor.insertSnippet(
				block.insertText as vscode.SnippetString,
				block.range as vscode.Range,
			);
			assert.notEqual(document.getText(), source);
			// run.ts parses these: the parser does not load in an editor.
			writeFileSync(join(process.env.TSUI_INSERTED!, `${at} ${label}`), document.getText());
		}
	},
	async 'a block is picked by typing its name'() {
		const { document, editor } = await open('export function App() @{\n\t\n}\n');
		cursorAt(editor, 26);
		await type('@');
		await wait(1000);
		await type('sw');
		await wait(500);
		await vscode.commands.executeCommand('acceptSelectedSuggestion');
		await wait(300);
		assert.match(document.lineAt(1).text, /^\t@switch \(value\) \{$/);
	},
	async 'typing @{ and Enter breaks the line'() {
		const { document, editor } = await open('export function App() ');
		cursorAt(editor, 22);
		await type('@');
		await wait(1000);
		await type('{');
		await wait(500);
		await type('\n');
		assert.match(document.getText(), /^export function App\(\) @\{\n[\t ]+\n\}$/);
	},
	async 'blocks fold'() {
		const { editor } = await open(
			'export function App() @{\n\t<main>\n\t\t<p>a</p>\n\t</main>\n}\nconst last = 1;\n',
		);
		cursorAt(editor, 0);
		await vscode.commands.executeCommand('editor.fold');
		await vscode.commands.executeCommand('cursorDown');
		assert.ok(
			editor.selection.active.line >= 4,
			`the cursor went to line ${editor.selection.active.line}`,
		);
	},
};

const typeChecks: Record<string, () => Promise<void>> = {
	async 'TypeScript 7 reports a type error in a .tsui file'() {
		const uri = vscode.Uri.file(
			join(vscode.workspace.workspaceFolders![0]!.uri.fsPath, 'src/Wrong.tsui'),
		);
		await vscode.window.showTextDocument(uri);
		let errors: vscode.Diagnostic[] = [];
		for (let tries = 0; tries < 60 && !errors.length; tries++) {
			await wait(500);
			errors = vscode.languages.getDiagnostics(uri);
		}
		assert.deepEqual(
			errors.map(({ message, range }) => [message, range.start.character]),
			[["Type 'string' is not assignable to type 'number'.", 13]],
		);
		const hovers = await vscode.commands.executeCommand<vscode.Hover[]>(
			'vscode.executeHoverProvider',
			uri,
			new vscode.Position(0, 14),
		);
		assert.match(
			hovers
				.flatMap(({ contents }) =>
					contents.map((content) =>
						typeof content === 'string' ? content : content.value,
					),
				)
				.join('\n'),
			/const wrong: number/,
		);
	},
	async 'beside TypeScript 7, <div> still closes once'() {
		const uri = vscode.Uri.file(
			join(vscode.workspace.workspaceFolders![0]!.uri.fsPath, 'src/Element.tsui'),
		);
		const editor = await vscode.window.showTextDocument(uri);
		await wait(1000);
		cursorAt(editor, editor.document.getText().lastIndexOf(';'));
		await type('<div>');
		await wait(2000);
		assert.equal(editor.document.lineAt(1).text, 'export const element = <div></div>;');
	},
};

export async function run(): Promise<void> {
	const failed: string[] = [];
	await wait(2000);
	const all = process.env.TSUI_TYPES
		? { ...typeChecks, ...styleTypeChecks }
		: { ...checks, ...styleChecks };
	for (const [name, check] of Object.entries(all)) {
		try {
			await check();
			report(`ok ${name}`);
		} catch (error) {
			failed.push(name);
			report(`FAILED ${name}\n${error instanceof Error ? error.message : String(error)}`);
		}
	}
	await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
	if (failed.length) throw new Error(`${failed.length} failed`);
}
