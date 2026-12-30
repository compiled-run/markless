import * as vscode from 'vscode';
import { registerBlocks } from './blocks.ts';
import { closingTagAt } from './closing-tag.ts';
import { registerStyles } from './styles.ts';

// TypeScript 7 reads .tsui files through the content mapper a project's tsconfig.json names, once an extension has told it
// about them. Any of these can be the one that runs it.
const TYPESCRIPT_EXTENSIONS = [
	'vscode.typescript-language-features',
	'TypeScriptTeam.vscode-typescript',
	'TypeScriptTeam.native-preview',
];

type TypeScriptApi = {
	readonly registerContentMappers?: (
		extensionId: string,
		mappers: ReadonlyArray<{ readonly extensions: readonly string[] }>,
	) => vscode.Disposable;
};

export function activate(context: vscode.ExtensionContext): void {
	context.subscriptions.push(vscode.workspace.onDidChangeTextDocument(closeTag));
	registerBlocks(context);
	registerStyles(context);
	const register = registerWithTypeScript(context);
	if (vscode.workspace.isTrusted) register();
	context.subscriptions.push(
		vscode.workspace.onDidGrantWorkspaceTrust(register),
		vscode.extensions.onDidChange(() => {
			if (vscode.workspace.isTrusted) register();
		}),
	);
}

function closeTag({ document, contentChanges, reason }: vscode.TextDocumentChangeEvent): void {
	const [change, ...others] = contentChanges;
	const editor = vscode.window.activeTextEditor;
	if (!change || others.length > 0 || change.text !== '>' || reason !== undefined) return;
	if (
		document.languageId !== 'tsui' ||
		editor?.document !== document ||
		editor.selections.length !== 1
	)
		return;
	if (!vscode.workspace.getConfiguration('tsui', document).get('autoClosingTags.enabled', true))
		return;
	const offset = change.rangeOffset + 1;
	const tag = closingTagAt(document.getText(), offset);
	if (!tag) return;
	const snippet = new vscode.SnippetString().appendPlaceholder('', 0).appendText(tag);
	void editor.insertSnippet(snippet, document.positionAt(offset), {
		undoStopBefore: false,
		undoStopAfter: false,
	});
}

/** Registers .tsui with every TypeScript extension there is, once each; call it again when extensions change. */
function registerWithTypeScript(context: vscode.ExtensionContext): () => void {
	const registered = new Map<string, vscode.Disposable | undefined>();
	context.subscriptions.push({
		dispose: () => {
			for (const registration of registered.values()) registration?.dispose();
		},
	});
	return () => {
		for (const id of TYPESCRIPT_EXTENSIONS) {
			const extension = vscode.extensions.getExtension<TypeScriptApi | undefined>(id);
			if (!extension) {
				registered.get(id)?.dispose();
				registered.delete(id);
			} else if (!registered.has(id)) {
				registered.set(id, undefined);
				extension.activate().then(
					(api) => {
						registered.set(
							id,
							api?.registerContentMappers?.(context.extension.id, [
								{ extensions: ['.tsui'] },
							]),
						);
					},
					() => registered.delete(id),
				);
			}
		}
	};
}
