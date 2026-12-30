import { type ChildProcess, fork } from 'node:child_process';
import { join } from 'node:path';
import * as vscode from 'vscode';

/** Text of a file, in the component written at that place of the file. */
export type Span = { readonly start: number; readonly end: number; readonly component: number };
export type ClassName = Span & { readonly name: string };
export type Markup = {
	/** The CSS of each `<style>`. */
	readonly sheets: Span[];
	/** Each name in a `class` attribute. */
	readonly classes: ClassName[];
	/** The strings of the `class` attributes, empty ones included. */
	readonly classTexts: Span[];
};

export type MarkupRequest = { readonly id: number; readonly filename: string; readonly source: string };
export type MarkupAnswer = {
	readonly id: number;
	readonly markup?: Markup;
	/** Why there is no compiler to read the file with. */
	readonly unavailable?: string;
};

type Reading = { version: number; answer: Promise<Markup>; last: Markup };

/** Where the styles and classes of the open .tsui files are, as the project's own compiler reads them. */
export class MarkupReader implements vscode.Disposable {
	readonly #script: string;
	readonly #log: vscode.LogOutputChannel;
	readonly #readings = new WeakMap<vscode.TextDocument, Reading>();
	readonly #waiting = new Map<number, (answer: MarkupAnswer) => void>();
	readonly #changes: vscode.Disposable;
	#process: ChildProcess | undefined;
	#nextId = 0;
	#reason = '';

	constructor(context: vscode.ExtensionContext) {
		this.#script = join(context.extensionPath, 'dist/markup-process.cjs');
		this.#log = vscode.window.createOutputChannel('TSUI', { log: true });
		this.#changes = vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
			const reading = this.#readings.get(document);
			if (reading) reading.last = moved(reading.last, contentChanges);
		});
	}

	dispose(): void {
		this.#changes.dispose();
		this.#log.dispose();
		this.#process?.kill();
	}

	/** While a file is too broken to read, the last reading answers, moved along with what was typed since. */
	read(document: vscode.TextDocument): Promise<Markup> {
		const known = this.#readings.get(document);
		if (known?.version === document.version) return known.answer;
		const { version } = document;
		const last = known?.last ?? { sheets: [], classes: [], classTexts: [] };
		const reading: Reading = {
			version,
			last,
			answer: this.#ask(document).then(({ markup }) => {
				if (markup && document.version === version) reading.last = markup;
				return markup ?? last;
			}),
		};
		this.#readings.set(document, reading);
		return reading.answer;
	}

	async #ask(document: vscode.TextDocument): Promise<MarkupAnswer> {
		const id = ++this.#nextId;
		const file =
			document.uri.scheme === 'file'
				? document.uri
				: vscode.workspace.workspaceFolders?.[0] &&
					vscode.Uri.joinPath(vscode.workspace.workspaceFolders[0].uri, 'untitled.tsui');
		// The compiler is code of the workspace.
		if (!vscode.workspace.isTrusted || file?.scheme !== 'file') return { id };
		const request: MarkupRequest = { id, filename: file.fsPath, source: document.getText() };
		const answer = await new Promise<MarkupAnswer>((done) => {
			this.#waiting.set(id, done);
			this.#running().send(request, (error) => error && this.#answer({ id }));
		});
		if (answer.unavailable && answer.unavailable !== this.#reason) {
			this.#reason = answer.unavailable;
			this.#log.warn(`No style help in ${file.fsPath}: ${answer.unavailable}`);
		}
		return answer;
	}

	#answer(answer: MarkupAnswer): void {
		this.#waiting.get(answer.id)?.(answer);
		this.#waiting.delete(answer.id);
	}

	#running(): ChildProcess {
		if (this.#process) return this.#process;
		const child = fork(this.#script, { execArgv: [], stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
		child.stderr!.on('data', (text) => this.#log.error(String(text).trim()));
		child.on('message', (answer: MarkupAnswer) => this.#answer(answer));
		const stopped = () => {
			if (this.#process !== child) return;
			this.#process = undefined;
			for (const id of this.#waiting.keys()) this.#answer({ id });
		};
		child.on('error', stopped);
		child.on('exit', stopped);
		return (this.#process = child);
	}
}

function moved(
	markup: Markup,
	changes: readonly vscode.TextDocumentContentChangeEvent[],
): Markup {
	let { sheets, classes, classTexts } = markup;
	// The last change in the file comes first, so the offsets of the others still hold.
	for (const { rangeOffset, rangeLength, text } of [...changes].sort(
		(a, b) => b.rangeOffset - a.rangeOffset,
	)) {
		const end = rangeOffset + rangeLength;
		const by = text.length - rangeLength;
		const move = <T extends Span>(spans: readonly T[], grows: boolean): T[] =>
			spans.flatMap((span) => {
				if (grows && span.start <= rangeOffset && end <= span.end)
					return [{ ...span, end: span.end + by }];
				if (end <= span.start) return [{ ...span, start: span.start + by, end: span.end + by }];
				return rangeOffset >= span.end ? [span] : [];
			});
		sheets = move(sheets, true);
		classTexts = move(classTexts, true);
		classes = move(classes, false);
	}
	return { sheets, classes, classTexts };
}
