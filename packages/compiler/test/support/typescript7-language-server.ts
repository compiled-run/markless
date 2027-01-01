import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

type Message = {
	readonly id?: number;
	readonly method?: string;
	readonly params?: any;
	readonly result?: any;
	readonly error?: { readonly message: string };
};

export type LspPosition = { readonly line: number; readonly character: number };

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

const tsrxMapper = { package: '@markless/compiler', extensions: ['.tsui'] };

/** A throwaway project whose tsconfig hands `.tsui`, or what `contentMapper` names, to `@markless/compiler`. */
export function createEditorProject(
	packages: Readonly<Record<string, string>> = {},
	compilerOptions: Readonly<Record<string, unknown>> = {},
	contentMapper: Readonly<Record<string, unknown>> = tsrxMapper,
): string {
	const project = mkdtempSync(join(tmpdir(), 'markless-ts7-editor-'));
	const links: Record<string, string> = {
		'@markless/compiler': join(repoRoot, 'packages/compiler'),
		...packages,
	};
	for (const [name, target] of Object.entries(links)) {
		const path = join(project, 'node_modules', name);
		mkdirSync(dirname(path), { recursive: true });
		symlinkSync(target, path, 'dir');
	}
	writeFileSync(
		join(project, 'tsconfig.json'),
		JSON.stringify({
			contentMappers: [contentMapper],
			// The TSUI language server finds the compiler here.
			...(contentMapper === tsrxMapper && { tsrx: { compiler: '@markless/compiler/editor' } }),
			compilerOptions: {
				allowImportingTsExtensions: true,
				jsx: 'preserve',
				lib: ['ES2023', 'DOM'],
				module: 'ESNext',
				moduleResolution: 'Bundler',
				noEmit: true,
				skipLibCheck: true,
				strict: true,
				target: 'ES2023',
				types: [],
				...compilerOptions,
			},
		}),
	);
	return project;
}

export function removeEditorProject(project: string): void {
	rmSync(project, { recursive: true, force: true });
}

/** The text without its `§` cursor marker, and the LSP position the marker stood at. */
export function cursorAt(marked: string): { text: string; position: LspPosition } {
	const before = marked.slice(0, marked.indexOf('§')).split('\n');
	return {
		text: marked.replace('§', ''),
		position: { line: before.length - 1, character: before.at(-1)!.length },
	};
}

/** TypeScript 7.1's language server over stdio, allowed to run the project's content mapper. */
export class TypeScript7LanguageServer {
	readonly #process: ChildProcessWithoutNullStreams;
	readonly #pending = new Map<number, (message: Message) => void>();
	readonly #versions = new Map<string, number>();
	readonly #stderr: string[] = [];
	readonly #settings: Readonly<Record<string, unknown>>;
	#buffer = Buffer.alloc(0);
	#nextId = 0;

	private constructor(project: string, settings: Readonly<Record<string, unknown>>) {
		this.#settings = settings;
		const tsc = join(repoRoot, 'node_modules/typescript/bin/tsc');
		this.#process = spawn(process.execPath, [tsc, '--lsp', '--stdio'], {
			cwd: project,
			stdio: 'pipe',
		});
		this.#process.stdout.on('data', (chunk: Buffer) => this.#receive(chunk));
		this.#process.stderr.on('data', (chunk: Buffer) => this.#stderr.push(String(chunk)));
	}

	/** `settings` answers the server's `workspace/configuration` pulls by section, as an editor's settings do. */
	static async start(
		project: string,
		settings: Readonly<Record<string, unknown>> = {},
	): Promise<TypeScript7LanguageServer> {
		const server = new TypeScript7LanguageServer(project, settings);
		const rootUri = pathToFileURL(project).href;
		await server.#request('initialize', {
			processId: process.pid,
			rootUri,
			workspaceFolders: [{ uri: rootUri, name: 'project' }],
			capabilities: {
				workspace: {
					configuration: true,
					didChangeWatchedFiles: { dynamicRegistration: true },
				},
				textDocument: {
					// What VS Code sends: without resolveSupport the server offers no automatic imports.
					completion: {
						contextSupport: true,
						completionItem: {
							snippetSupport: true,
							labelDetailsSupport: true,
							resolveSupport: { properties: ['documentation', 'detail', 'additionalTextEdits'] },
						},
						completionList: { itemDefaults: ['commitCharacters', 'editRange', 'data'] },
					},
					definition: { linkSupport: true },
					hover: { contentFormat: ['markdown'] },
				},
			},
			initializationOptions: { runExternalCode: true },
		});
		server.#notify('initialized', {});
		return server;
	}

	show(file: string, text: string): void {
		writeFileSync(file, text);
		const uri = pathToFileURL(file).href;
		const version = (this.#versions.get(uri) ?? 0) + 1;
		this.#versions.set(uri, version);
		if (version === 1) {
			this.#notify('textDocument/didOpen', {
				textDocument: { uri, languageId: 'tsrx', version, text },
			});
		} else {
			this.#notify('textDocument/didChange', {
				textDocument: { uri, version },
				contentChanges: [{ text }],
			});
		}
	}

	/** Tells the server files were written, as an editor does after a save. */
	saved(...files: readonly string[]): void {
		this.#notify('workspace/didChangeWatchedFiles', {
			changes: files.map((file) => ({ uri: pathToFileURL(file).href, type: 2 })),
		});
	}

	async completionLabels(
		file: string,
		position: LspPosition,
		triggerCharacter?: string,
	): Promise<string[]> {
		const result = await this.#request('textDocument/completion', {
			textDocument: { uri: pathToFileURL(file).href },
			position,
			context: triggerCharacter ? { triggerKind: 2, triggerCharacter } : { triggerKind: 1 },
		});
		const items: any[] = Array.isArray(result) ? result : (result?.items ?? []);
		return items.map((item) => String(item.label));
	}

	/** The type line a hover shows at `position`: the code block TypeScript puts first, without its docs. */
	async hoverText(file: string, position: LspPosition): Promise<string> {
		const result = await this.#request('textDocument/hover', {
			textDocument: { uri: pathToFileURL(file).href },
			position,
		});
		const value: string = result?.contents?.value ?? '';
		return /```\w*\n([\s\S]*?)\n```/.exec(value)?.[1] ?? '';
	}

	/** The file's diagnostics as the server reports them: code, message, severity and tags. */
	async diagnostics(
		file: string,
	): Promise<Array<{ code: unknown; message: string; severity?: number; tags?: number[] } & LspPosition>> {
		const result = await this.#request('textDocument/diagnostic', {
			textDocument: { uri: pathToFileURL(file).href },
		});
		return (result?.items ?? []).map((item: any) => ({
			code: item.code,
			message: item.message,
			severity: item.severity,
			tags: item.tags,
			line: item.range.start.line,
			character: item.range.start.character,
		}));
	}

	/** The whole hover at `position`: its code block and the doc text TypeScript shows under it. */
	async hover(file: string, position: LspPosition): Promise<{ code: string; docs: string }> {
		const result = await this.#request('textDocument/hover', {
			textDocument: { uri: pathToFileURL(file).href },
			position,
		});
		const value: string = result?.contents?.value ?? '';
		const block = /```\w*\n([\s\S]*?)\n```/.exec(value);
		return {
			code: block?.[1] ?? '',
			docs: (block ? value.slice(block.index + block[0].length) : value).trim(),
		};
	}

	/** Every inlay hint over the file, as label text. */
	async inlayHintLabels(file: string, text: string): Promise<string[]> {
		const lines = text.split('\n');
		const result = await this.#request('textDocument/inlayHint', {
			textDocument: { uri: pathToFileURL(file).href },
			range: {
				start: { line: 0, character: 0 },
				end: { line: lines.length - 1, character: lines.at(-1)!.length },
			},
		});
		return (result ?? []).map((hint: { label: string | Array<{ value: string }> }) =>
			typeof hint.label === 'string'
				? hint.label
				: hint.label.map((part) => part.value).join(''),
		);
	}

	/** The detail line the server gives a completion item once resolved. */
	async completionDetail(file: string, position: LspPosition, label: string): Promise<string> {
		const result = await this.#request('textDocument/completion', {
			textDocument: { uri: pathToFileURL(file).href },
			position,
			context: { triggerKind: 1 },
		});
		const items: any[] = Array.isArray(result) ? result : (result?.items ?? []);
		const item = items.find((candidate) => candidate.label === label);
		if (!item) return '';
		const resolved = await this.#request('completionItem/resolve', item);
		return String(resolved?.detail ?? item.detail ?? '');
	}

	/** The text edits accepting the completion `label` makes elsewhere in the file, such as its import. */
	async completionEdits(
		file: string,
		position: LspPosition,
		label: string,
	): Promise<Array<{ line: number; newText: string }>> {
		const result = await this.#request('textDocument/completion', {
			textDocument: { uri: pathToFileURL(file).href },
			position,
			context: { triggerKind: 1 },
		});
		const items: any[] = Array.isArray(result) ? result : (result?.items ?? []);
		const item = items.find((candidate) => candidate.label === label);
		if (!item) return [];
		const resolved = await this.#request('completionItem/resolve', item);
		return (resolved?.additionalTextEdits ?? []).map((edit: any) => ({
			line: edit.range.start.line,
			newText: edit.newText,
		}));
	}

	/** Where go to definition lands from `position`, as file path and LSP range start. */
	async definition(
		file: string,
		position: LspPosition,
	): Promise<Array<{ file: string } & LspPosition>> {
		const result = await this.#request('textDocument/definition', {
			textDocument: { uri: pathToFileURL(file).href },
			position,
		});
		const locations: any[] = Array.isArray(result) ? result : result ? [result] : [];
		return locations.map((location) => ({
			file: fileURLToPath(location.targetUri ?? location.uri),
			...(location.targetSelectionRange ?? location.range).start,
		}));
	}

	/** Every reference to the symbol at `position`, declaration included. */
	async references(
		file: string,
		position: LspPosition,
	): Promise<Array<{ file: string } & LspPosition>> {
		const result = await this.#request('textDocument/references', {
			textDocument: { uri: pathToFileURL(file).href },
			position,
			context: { includeDeclaration: true },
		});
		return (result ?? []).map((location: any) => ({
			file: fileURLToPath(location.uri),
			...location.range.start,
		}));
	}

	/** The edits renaming the symbol at `position` to `newName` makes, per file. */
	async rename(
		file: string,
		position: LspPosition,
		newName: string,
	): Promise<Array<{ file: string; newText: string } & LspPosition>> {
		const result = await this.#request('textDocument/rename', {
			textDocument: { uri: pathToFileURL(file).href },
			position,
			newName,
		});
		const edits: Array<{ file: string; newText: string } & LspPosition> = [];
		for (const [uri, changes] of Object.entries<any[]>(result?.changes ?? {}))
			for (const change of changes)
				edits.push({
					file: fileURLToPath(uri),
					newText: change.newText,
					...change.range.start,
				});
		for (const documentChange of result?.documentChanges ?? [])
			for (const change of documentChange.edits ?? [])
				edits.push({
					file: fileURLToPath(documentChange.textDocument.uri),
					newText: change.newText,
					...change.range.start,
				});
		return edits;
	}

	/** The closing tag TypeScript 7.1 inserts after a `>` typed just before `position`, if any. */
	async closingTagAfter(file: string, position: LspPosition): Promise<string | undefined> {
		const result = await this.#request('textDocument/_vs_onAutoInsert', {
			_vs_textDocument: { uri: pathToFileURL(file).href },
			_vs_position: position,
			_vs_ch: '>',
		});
		return result?._vs_textEdit?.newText;
	}

	async close(): Promise<void> {
		const exited = new Promise((resolve) => this.#process.once('exit', resolve));
		this.#process.kill();
		await exited;
	}

	#request(method: string, params: unknown): Promise<any> {
		const id = ++this.#nextId;
		return new Promise((resolve, reject) => {
			this.#pending.set(id, (message) =>
				message.error
					? reject(new Error(`${message.error.message}\n${this.#stderr.join('')}`))
					: resolve(message.result),
			);
			this.#send({ jsonrpc: '2.0', id, method, params });
		});
	}

	#notify(method: string, params: unknown): void {
		this.#send({ jsonrpc: '2.0', method, params });
	}

	#send(message: object): void {
		const body = JSON.stringify(message);
		this.#process.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
	}

	#receive(chunk: Buffer): void {
		this.#buffer = Buffer.concat([this.#buffer, chunk]);
		for (;;) {
			const headerEnd = this.#buffer.indexOf('\r\n\r\n');
			if (headerEnd < 0) return;
			const header = this.#buffer.subarray(0, headerEnd).toString();
			const length = Number(/Content-Length: (\d+)/i.exec(header)?.[1]);
			const bodyStart = headerEnd + 4;
			if (this.#buffer.length < bodyStart + length) return;
			const message = JSON.parse(
				this.#buffer.subarray(bodyStart, bodyStart + length).toString(),
			) as Message;
			this.#buffer = this.#buffer.subarray(bodyStart + length);
			if (message.id !== undefined && message.method) {
				// The server asks for settings and registrations; an empty answer keeps its defaults.
				const result =
					message.method === 'workspace/configuration'
						? message.params.items.map(
								(item: { section?: string }) =>
									this.#settings[item.section ?? ''] ?? null,
							)
						: null;
				this.#send({ jsonrpc: '2.0', id: message.id, result });
			} else if (message.id !== undefined) {
				this.#pending.get(message.id)?.(message);
				this.#pending.delete(message.id);
			}
		}
	}
}
