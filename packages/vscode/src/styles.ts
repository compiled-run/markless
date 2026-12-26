import { createRequire } from 'node:module';
import { join } from 'node:path';
import * as vscode from 'vscode';
import type { Styles } from './css.ts';
import { MarkupReader } from './markup.ts';

/** How long typing rests before the problems of a style are looked for again. */
const PAUSE = 300;

/** Help with the CSS in `<style>` and with the class names that use it. */
export function registerStyles(context: vscode.ExtensionContext): void {
	const reader = new MarkupReader(context);
	const styles = new WeakMap<vscode.TextDocument, { version: number; styles: Styles }>();
	// The CSS service is most of this extension, so it loads with the first style.
	const load = (): typeof import('./css.ts') =>
		createRequire(__filename)(join(context.extensionPath, 'dist/css.cjs'));

	const stylesOf = async (document: vscode.TextDocument): Promise<Styles | undefined> => {
		// The editor wants an answer for the text it asked about, even when more was typed since.
		const { version } = document;
		const text = document.getText();
		const markup = await reader.read(document);
		if (markup.sheets.length === 0) return;
		const known = styles.get(document);
		if (known?.version === version) return known.styles;
		const { Styles } = load();
		const read = { version, styles: new Styles(document.uri, text, markup) };
		if (!known || known.version < version) styles.set(document, read);
		return read.styles;
	};

	const { languages } = vscode;
	context.subscriptions.push(
		reader,
		languages.registerHoverProvider('tsui', {
			provideHover: async (document, position) => (await stylesOf(document))?.hover(position),
		}),
		languages.registerCompletionItemProvider(
			'tsui',
			{
				provideCompletionItems: async (document, position) =>
					(await stylesOf(document))?.complete(position),
			},
			'/',
			'-',
			':',
			'.',
			'#',
			'"',
			"'",
			' ',
		),
		languages.registerDefinitionProvider('tsui', {
			provideDefinition: async (document, position) =>
				(await stylesOf(document))?.definition(position),
		}),
		languages.registerReferenceProvider('tsui', {
			provideReferences: async (document, position) =>
				(await stylesOf(document))?.references(position),
		}),
		languages.registerDocumentSymbolProvider(
			'tsui',
			{
				provideDocumentSymbols: async (document) => (await stylesOf(document))?.symbols(),
			},
			{ label: 'Styles' },
		),
		languages.registerColorProvider('tsui', {
			provideDocumentColors: async (document) => (await stylesOf(document))?.colors() ?? [],
			provideColorPresentations: async (color, { document, range }) =>
				(await stylesOf(document))?.colorPresentations(color, range),
		}),
	);
	reportProblems(context, stylesOf);
}

function reportProblems(
	context: vscode.ExtensionContext,
	stylesOf: (document: vscode.TextDocument) => Promise<Styles | undefined>,
): void {
	const collection = vscode.languages.createDiagnosticCollection('tsui-css');
	const found = new Map<string, ReturnType<Styles['problems']>>();
	const waiting = new Map<string, NodeJS.Timeout>();

	const show = (uri: vscode.Uri) => {
		const sheets = found.get(uri.toString());
		if (!sheets) return;
		const others = vscode.languages
			.getDiagnostics(uri)
			.filter(({ source, severity }) => source !== 'css' && severity === vscode.DiagnosticSeverity.Error);
		const next = sheets.flatMap(({ sheet, problems }) =>
			// The compiler reports CSS it cannot read too, through TypeScript: one error for one mistake.
			others.some(({ range }) => sheet.contains(range))
				? problems.filter(({ severity }) => severity !== vscode.DiagnosticSeverity.Error)
				: problems,
		);
		const shown = collection.get(uri) ?? [];
		// Setting them anew tells this extension that they changed, so only a difference is set.
		if (next.length !== shown.length || next.some((problem, index) => !same(problem, shown[index]!)))
			collection.set(uri, next);
	};
	const check = (document: vscode.TextDocument, after = PAUSE) => {
		if (document.languageId !== 'tsui') return;
		const key = document.uri.toString();
		clearTimeout(waiting.get(key));
		waiting.set(
			key,
			setTimeout(async () => {
				waiting.delete(key);
				const { version } = document;
				const styles = await stylesOf(document);
				if (document.version !== version || document.isClosed) return;
				found.set(key, styles?.problems() ?? []);
				show(document.uri);
			}, after),
		);
	};
	const checkAll = () => {
		for (const document of vscode.workspace.textDocuments) check(document, 0);
	};

	context.subscriptions.push(
		collection,
		{ dispose: () => waiting.forEach((timer) => clearTimeout(timer)) },
		vscode.workspace.onDidOpenTextDocument((document) => check(document, 0)),
		vscode.workspace.onDidChangeTextDocument(({ document }) => check(document)),
		vscode.workspace.onDidCloseTextDocument(({ uri }) => {
			const key = uri.toString();
			clearTimeout(waiting.get(key));
			waiting.delete(key);
			found.delete(key);
			collection.delete(uri);
		}),
		vscode.languages.onDidChangeDiagnostics(({ uris }) => uris.forEach(show)),
		vscode.workspace.onDidChangeConfiguration((event) => {
			if (event.affectsConfiguration('css')) checkAll();
		}),
		vscode.workspace.onDidGrantWorkspaceTrust(checkAll),
	);
	checkAll();
}

function same(a: vscode.Diagnostic, b: vscode.Diagnostic): boolean {
	return a.message === b.message && a.range.isEqual(b.range) && a.severity === b.severity;
}
