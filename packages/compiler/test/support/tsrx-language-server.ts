import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

type Message = {
	readonly id?: number;
	readonly method?: string;
	readonly params?: any;
	readonly result?: any;
	readonly error?: { readonly message: string };
};

export type LanguageServerPosition = { readonly line: number; readonly character: number };

/** The upstream TSRX language server over stdio on the TypeScript 7 backend, as the VS Code extension runs it beside TypeScript 7.1. */
export class TsrxLanguageServer {
	readonly #process: ChildProcessWithoutNullStreams;
	readonly #pending = new Map<number, (message: Message) => void>();
	#buffer = Buffer.alloc(0);
	#nextId = 0;
	#versions = new Map<string, number>();

	private constructor(project: string) {
		const require = createRequire(join(process.cwd(), 'packages/compiler/package.json'));
		const manifestPath = require.resolve('@tsrx/language-server/package.json');
		const manifest = require(manifestPath) as { bin: Record<string, string> };
		const bin = join(dirname(manifestPath), manifest.bin['tsrx-language-server']!);
		this.#process = spawn(process.execPath, [bin, '--stdio', '--typescript-backend=native'], { cwd: project, stdio: 'pipe' });
		this.#process.stdout.on('data', (chunk: Buffer) => this.#receive(chunk));
	}

	static async start(project: string): Promise<TsrxLanguageServer> {
		const server = new TsrxLanguageServer(project);
		const rootUri = pathToFileURL(project).href;
		await server.#request('initialize', {
			processId: process.pid,
			rootUri,
			workspaceFolders: [{ uri: rootUri, name: 'project' }],
			capabilities: {
				textDocument: { completion: { completionItem: { snippetSupport: true } } },
				workspace: { configuration: true, workspaceFolders: true },
			},
			initializationOptions: {
				typescriptBackend: 'native',
				restartNotification: true,
				closeTagsOnType: false,
			},
		});
		server.#notify('initialized', {});
		return server;
	}

	show(file: string, text: string): void {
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

	async completionLabels(
		file: string,
		position: LanguageServerPosition,
		triggerCharacter: string,
	): Promise<{ labels: string[]; items: any[] }> {
		const result = await this.#request('textDocument/completion', {
			textDocument: { uri: pathToFileURL(file).href },
			position,
			context: { triggerKind: 2, triggerCharacter },
		});
		const items: any[] = Array.isArray(result) ? result : (result?.items ?? []);
		return { labels: items.map((item) => String(item.label)), items };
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
				message.error ? reject(new Error(message.error.message)) : resolve(message.result),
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
						? message.params.items.map(() => null)
						: null;
				this.#send({ jsonrpc: '2.0', id: message.id, result });
			} else if (message.id !== undefined) {
				this.#pending.get(message.id)?.(message);
				this.#pending.delete(message.id);
			}
		}
	}
}
