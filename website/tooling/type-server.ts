// TypeScript's language server over stdio, for the docs: what a hover shows, and what the code gets wrong.
import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import type { Socket } from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';

type Message = {
	readonly id?: number;
	readonly method?: string;
	readonly params?: { readonly items?: readonly unknown[] };
	readonly result?: unknown;
	readonly error?: { readonly message: string };
};

export type Position = { readonly line: number; readonly character: number };

export type Hover = {
	readonly contents: { readonly value: string };
	readonly range?: { readonly start: Position; readonly end: Position };
};

export type Problem = {
	readonly code?: number | string;
	readonly range: { readonly start: Position; readonly end: Position };
};

const TSC = fileURLToPath(new URL('../bin/tsc', import.meta.resolve('typescript')));

export class TypeServer {
	readonly #process: ChildProcessWithoutNullStreams;
	readonly #pending = new Map<
		number,
		{ resolve(result: unknown): void; reject(error: Error): void }
	>();
	readonly #ready: Promise<unknown>;
	readonly #uri: string;
	#buffer = Buffer.alloc(0);
	#nextId = 0;
	#version = 0;

	/** Serves one `file` of the project in `directory`; its text is what `show` last said. */
	constructor(directory: string, file: string) {
		this.#uri = pathToFileURL(file).href;
		this.#process = spawn(process.execPath, [TSC, '--lsp', '--stdio'], {
			cwd: directory,
			stdio: ['pipe', 'pipe', 'pipe'],
		});
		this.#process.stdout.on('data', (chunk: Buffer) => this.#receive(chunk));
		this.#process.stderr.resume();
		this.#process.on('exit', () => {
			for (const { reject } of this.#pending.values())
				reject(new Error('The TypeScript language server stopped.'));
			this.#pending.clear();
		});
		const rootUri = pathToFileURL(directory).href;
		this.#ready = this.#request('initialize', {
			processId: process.pid,
			rootUri,
			workspaceFolders: [{ uri: rootUri, name: 'docs' }],
			capabilities: {
				workspace: { configuration: true },
				textDocument: { hover: { contentFormat: ['markdown'] } },
			},
			// Lets the project's content mapper run, which compiles `.tsui`.
			initializationOptions: { runExternalCode: true },
		}).then(() => this.#notify('initialized', {}));
	}

	async show(text: string): Promise<void> {
		await this.#ready;
		this.#version += 1;
		if (this.#version === 1)
			this.#notify('textDocument/didOpen', {
				textDocument: { uri: this.#uri, languageId: 'tsui', version: 1, text },
			});
		else
			this.#notify('textDocument/didChange', {
				textDocument: { uri: this.#uri, version: this.#version },
				contentChanges: [{ text }],
			});
	}

	async hover(position: Position): Promise<Hover | null> {
		return (await this.#request('textDocument/hover', {
			textDocument: { uri: this.#uri },
			position,
		})) as Hover | null;
	}

	async problems(): Promise<readonly Problem[]> {
		const report = (await this.#request('textDocument/diagnostic', {
			textDocument: { uri: this.#uri },
		})) as { readonly items?: readonly Problem[] } | null;
		return report?.items ?? [];
	}

	stop(): void {
		this.#process.kill();
	}

	#request(method: string, params: object): Promise<unknown> {
		const id = ++this.#nextId;
		this.#holdProcess(true);
		return new Promise((resolve, reject) => {
			this.#pending.set(id, { resolve, reject });
			this.#send({ id, method, params });
		});
	}

	#notify(method: string, params: object): void {
		this.#send({ method, params });
	}

	#send(message: object): void {
		const body = JSON.stringify({ jsonrpc: '2.0', ...message });
		this.#process.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
	}

	/** An idle server does not keep this process alive; an open question does. */
	#holdProcess(hold: boolean): void {
		const streams = [this.#process.stdin, this.#process.stdout, this.#process.stderr] as Socket[];
		for (const handle of [this.#process, ...streams]) handle[hold ? 'ref' : 'unref']();
	}

	#receive(chunk: Buffer): void {
		this.#buffer = Buffer.concat([this.#buffer, chunk]);
		for (;;) {
			const headerEnd = this.#buffer.indexOf('\r\n\r\n');
			if (headerEnd < 0) return;
			const header = this.#buffer.subarray(0, headerEnd).toString();
			const bodyStart = headerEnd + 4;
			const bodyEnd = bodyStart + Number(/Content-Length: (\d+)/i.exec(header)?.[1]);
			if (this.#buffer.length < bodyEnd) return;
			const message = JSON.parse(this.#buffer.subarray(bodyStart, bodyEnd).toString()) as Message;
			this.#buffer = this.#buffer.subarray(bodyEnd);
			this.#handle(message);
		}
	}

	#handle(message: Message): void {
		if (message.id === undefined) return;
		if (message.method) {
			// The server asks for settings and registrations; empty answers keep its defaults.
			this.#send({ id: message.id, result: message.params?.items?.map(() => null) ?? null });
			return;
		}
		const waiting = this.#pending.get(message.id);
		this.#pending.delete(message.id);
		if (this.#pending.size === 0) this.#holdProcess(false);
		if (message.error) waiting?.reject(new Error(message.error.message));
		else waiting?.resolve(message.result);
	}
}
